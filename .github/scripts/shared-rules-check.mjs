import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const MAX_REPLY_BYTES = 256 * 1024 * 1024
const CASES_EXTENSION = '.json'

const frontend = resolve(process.argv[2] ?? '.')
const root = resolve(frontend, '../..')
const rules = join(root, '.github/scripts/shared-rules')
const casesDirectory = join(rules, 'cases')
const { build } = createRequire(join(frontend, 'package.json'))('esbuild')

const AUTH_FIELD = 'auth'

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

const dropsEmpty = (value) => {
  if (Array.isArray(value)) return value.map(dropsEmpty)
  if (!isObject(value)) return value
  const kept = Object.entries(value)
    .map(([name, member]) => [name, dropsEmpty(member)])
    .filter(([, member]) => ![undefined, '', false, 0].includes(member) && !(isObject(member) && Object.keys(member).length === 0))
  return Object.fromEntries(kept)
}

const withoutAbsent = (value) => {
  if (Array.isArray(value)) return value.map(withoutAbsent)
  if (!isObject(value)) return value
  return Object.fromEntries(Object.entries(value).map(([name, member]) => [name, name === AUTH_FIELD ? dropsEmpty(member) : withoutAbsent(member)]))
}

const normalized = (value) => withoutAbsent(JSON.parse(JSON.stringify(value ?? null)))

const scratch = mkdtempSync(join(tmpdir(), 'gostman-shared-rules-'))
try {
  const outfile = join(scratch, 'families.mjs')
  await build({ entryPoints: [join(rules, 'families.mjs')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'error' })
  const { families } = await import(pathToFileURL(outfile))

  const goReply = JSON.parse(execFileSync('go', ['run', './.github/scripts/shared-rules', casesDirectory], { cwd: root, maxBuffer: MAX_REPLY_BYTES, encoding: 'utf8' }))

  const failures = []
  let compared = 0
  for (const file of readdirSync(casesDirectory).filter((name) => name.endsWith(CASES_EXTENSION)).sort()) {
    const family = basename(file, CASES_EXTENSION)
    assert.ok(families[family], `${family}: no JavaScript rule is registered for these cases`)
    const cases = JSON.parse(readFileSync(join(casesDirectory, file), 'utf8'))
    const answers = goReply[family]
    assert.equal(answers?.length, cases.length, `${family}: Go answered ${answers?.length} of ${cases.length} cases`)
    cases.forEach((input, index) => {
      const go = answers[index]
      let js
      try {
        js = { result: families[family](input) }
      } catch (error) {
        js = { error: String(error?.message ?? error) }
      }
      compared += 1
      if (go.error || js.error) {
        failures.push(`${family} / ${input.name}: ${go.error ? `Go failed: ${go.error}` : ''} ${js.error ? `JavaScript failed: ${js.error}` : ''}`.trim())
        return
      }
      try {
        assert.deepStrictEqual(normalized(js.result), normalized(go.result))
      } catch (error) {
        failures.push(`${family} / ${input.name}:\n${error.message}`)
      }
    })
  }
  if (failures.length > 0) {
    console.error(failures.join('\n\n'))
    console.error(`\n${failures.length} of ${compared} shared-rule cases differ between Go and JavaScript.`)
    process.exitCode = 1
  } else {
    console.log(`Go and JavaScript agree on ${compared} shared-rule cases.`)
  }
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
