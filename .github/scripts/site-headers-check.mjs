import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(process.argv[2] ?? '.')
const readJson = (file) => JSON.parse(readFileSync(resolve(root, file), 'utf8'))

const owner = readJson('siteheaders/rules.json')
const hosted = readJson('vercel.json').headers

const CONTENT_SECURITY_POLICY = 'Content-Security-Policy'
const headerMap = (entries) => Object.fromEntries(entries.map(({ key, value }) => [key, value]))

const expected = [
  { [CONTENT_SECURITY_POLICY]: owner.pagePolicy },
  { [CONTENT_SECURITY_POLICY]: owner.sandboxPolicy },
  ...owner.rules.map((rule) => rule.headers),
]
const found = hosted.map((entry) => headerMap(entry.headers))

for (const headers of expected) {
  assert.ok(found.some((candidate) => JSON.stringify(candidate) === JSON.stringify(headers)), `vercel.json has no header block for ${JSON.stringify(headers)}`)
}
for (const headers of found) {
  assert.ok(expected.some((candidate) => JSON.stringify(candidate) === JSON.stringify(headers)), `vercel.json sends headers that siteheaders/rules.json does not own: ${JSON.stringify(headers)}`)
}
const expandSource = (source) => {
  const group = source.match(/\(([^()]*\|[^()]*)\)/)
  if (!group) return [source]
  return group[1].split('|').flatMap((option) => expandSource(source.replace(group[0], option)))
}
const sorted = (paths) => [...paths].sort()
for (const entry of hosted) {
  const headers = headerMap(entry.headers)
  const rule = owner.rules.find((candidate) => JSON.stringify(candidate.headers) === JSON.stringify(headers))
  if (!rule) continue
  const paths = expandSource(entry.source)
  if (rule.exact) {
    assert.deepEqual(sorted(paths), sorted(rule.exact), `vercel.json source ${entry.source} does not name exactly the paths ${JSON.stringify(rule.exact)} of siteheaders/rules.json`)
  } else {
    assert.deepEqual(sorted(paths.map((path) => path.replace(/\(\.\*\)$/, ''))), sorted(rule.prefix), `vercel.json source ${entry.source} does not name exactly the prefixes ${JSON.stringify(rule.prefix)} of siteheaders/rules.json`)
  }
}
const sandboxEntry = hosted.find((entry) => headerMap(entry.headers)[CONTENT_SECURITY_POLICY] === owner.sandboxPolicy)
assert.ok(sandboxEntry.source.startsWith(owner.sandboxWorkerPrefix), 'the sandbox worker header block must name the sandbox worker path')
console.log('site headers match')
