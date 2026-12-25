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
const sandboxEntry = hosted.find((entry) => headerMap(entry.headers)[CONTENT_SECURITY_POLICY] === owner.sandboxPolicy)
assert.ok(sandboxEntry.source.startsWith(owner.sandboxWorkerPrefix), 'the sandbox worker header block must name the sandbox worker path')
console.log('site headers match')
