import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const frontend = resolve(process.argv[2] ?? '.')
const { build } = createRequire(join(frontend, 'package.json'))('esbuild')

const AUTH_CASES = [
  { name: 'basic', auth: { type: 'basic', username: 'smoke-user', password: 'smoke-pass' }, kept: ['type', 'username', 'password'] },
  { name: 'bearer', auth: { type: 'bearer', token: 'smoke-token' }, kept: ['type', 'token'] },
  { name: 'api key in the header', auth: { type: 'apikey', key: 'X-Key', value: 'smoke-value', in: 'header' }, kept: ['type', 'key', 'value', 'in'] },
  { name: 'api key in the query', auth: { type: 'apikey', key: 'key', value: 'smoke-value', in: 'query' }, kept: ['type', 'key', 'value', 'in'] },
  { name: 'oauth2', auth: { type: 'oauth2', oauth2: { grant: 'client_credentials', tokenUrl: 'http://127.0.0.1/token', clientId: 'smoke-id', clientSecret: 'smoke-secret' } }, kept: ['type'], oauth2: ['grant', 'tokenUrl', 'clientId', 'clientSecret'] },
]

const NOTHING_EXISTING = { folderIds: [], requestIds: [], flows: [] }

const picked = (source, keys) => Object.fromEntries(keys.map((key) => [key, source[key]]))

const expectedAuth = ({ auth, kept, oauth2 }) => ({
  ...picked(auth, kept),
  ...(oauth2 && { oauth2: picked(auth.oauth2, oauth2) }),
})

const actualAuth = (found, { kept, oauth2 }) => ({
  ...picked(found, kept),
  ...(oauth2 && { oauth2: picked(found.oauth2, oauth2) }),
})

const scratch = mkdtempSync(join(tmpdir(), 'gostman-import-auth-'))
try {
  const outfile = join(scratch, 'importExport.mjs')
  await build({
    entryPoints: [join(frontend, 'src/lib/data/importExport.js')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile,
    logLevel: 'error',
  })
  const { exportToGostman, parseImport, sanitizeImport } = await import(pathToFileURL(outfile))

  const raw = {
    folders: AUTH_CASES.map((entry, index) => ({ id: `folder-${index}`, name: `Folder ${entry.name}`, auth: entry.auth })),
    requests: AUTH_CASES.map((entry, index) => ({ id: `request-${index}`, name: `Request ${entry.name}`, method: 'GET', url: 'http://127.0.0.1/todos', folderId: `folder-${index}`, auth: entry.auth })),
  }

  const reviewed = sanitizeImport(raw, NOTHING_EXISTING)
  const exported = exportToGostman(reviewed.requests, reviewed.folders, [], reviewed.settings)
  const parsed = await parseImport(JSON.stringify(exported))
  assert.equal(parsed.success, true, 'the Gostman export of the reviewed import is not read back')
  const roundTrip = sanitizeImport(parsed, NOTHING_EXISTING)

  for (const [source, result] of [['import', reviewed], ['export and import again', roundTrip]]) {
    AUTH_CASES.forEach((entry) => {
      const request = result.requests.find((found) => found.name === `Request ${entry.name}`)
      const folder = result.folders.find((found) => found.name === `Folder ${entry.name}`)
      assert.deepEqual(actualAuth(request.auth, entry), expectedAuth(entry), `${source}: the ${entry.name} auth of a request changed`)
      assert.deepEqual(actualAuth(folder.auth, entry), expectedAuth(entry), `${source}: the ${entry.name} auth of a folder changed`)
    })
  }
  console.log(`Import kept the saved auth of ${AUTH_CASES.length} auth types on requests and folders, also after an export.`)
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
