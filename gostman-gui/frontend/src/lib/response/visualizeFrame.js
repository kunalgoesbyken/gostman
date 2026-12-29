import { resolvePreviewAddresses } from './previewAddresses'

const SECURE_WEB_SOURCES = 'https:'
const LOCAL_SOURCES = 'data:'
const LOCKED = "default-src 'none'; form-action 'none'; base-uri 'none'"
const policyFor = (imageSources) => `${LOCKED}; style-src 'unsafe-inline'; img-src ${imageSources}; font-src ${LOCAL_SOURCES}; media-src ${LOCAL_SOURCES}`
const STRICT_POLICY = policyFor(LOCAL_SOURCES)
const REMOTE_POLICY = policyFor(`${LOCAL_SOURCES} ${SECURE_WEB_SOURCES}`)
const DOCTYPE = '<!doctype'
const DOCTYPE_END = '>'
const REFRESH_DIRECTIVE = 'refresh'
const MAX_REFRESH_PASSES = 4
const PRIVATE_HEAD = '<meta name="referrer" content="no-referrer"><meta http-equiv="x-dns-prefetch-control" content="off">'

const BASE_STYLE = [
  'body{margin:12px;font:13px/1.5 system-ui,sans-serif;color:#1a1a1a;background:#fff;overflow-wrap:anywhere}',
  'table{border-collapse:collapse;width:100%}',
  'th,td{border:1px solid #d4d4d4;padding:4px 8px;text-align:left;vertical-align:top}',
  'th{background:#f3f3f3}',
].join('')

const policyTag = (policy) => `<meta http-equiv="Content-Security-Policy" content="${policy}">`

const serialized = (parsed) => (parsed.doctype ? new XMLSerializer().serializeToString(parsed.doctype) : '') + parsed.documentElement.outerHTML

const BLANK_TARGET_BASE = '<base target="_blank">'

const isRefresh = (meta) => meta.getAttribute('http-equiv').trim().toLowerCase() === REFRESH_DIRECTIVE

function removeRefreshMetas(parsed) {
  const refreshes = Array.from(parsed.querySelectorAll('meta[http-equiv]')).filter(isRefresh)
  refreshes.forEach((meta) => meta.remove())
  return refreshes.length
}

const unchanged = () => false

function settled(html, rewrite = unchanged) {
  let text = html
  for (let pass = 0; pass < MAX_REFRESH_PASSES; pass += 1) {
    const parsed = new DOMParser().parseFromString(text, 'text/html')
    const refreshes = removeRefreshMetas(parsed)
    const isRewritten = pass === 0 && rewrite(parsed)
    if (refreshes === 0 && !isRewritten) return text
    text = serialized(parsed)
  }
  return ''
}

function withHead(html, head) {
  const text = html.trimStart()
  if (text.slice(0, DOCTYPE.length).toLowerCase() !== DOCTYPE) return head + text
  const end = text.indexOf(DOCTYPE_END) + DOCTYPE_END.length
  return text.slice(0, end) + head + text.slice(end)
}

export const previewDocument = (html, { remote, url }) => settled(
  withHead(html, BLANK_TARGET_BASE + policyTag(remote ? REMOTE_POLICY : STRICT_POLICY) + PRIVATE_HEAD),
  remote ? (parsed) => resolvePreviewAddresses(parsed, url) : unchanged,
)

export const frameDocument = (html) => settled(
  `<!doctype html><html><head><meta charset="utf-8">${policyTag(STRICT_POLICY)}${BLANK_TARGET_BASE}`
  + `<style>${BASE_STYLE}</style></head><body>${html}</body></html>`,
)
