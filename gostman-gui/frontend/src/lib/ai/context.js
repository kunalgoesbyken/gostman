import { authSecretValues } from '../auth/authSecrets'
import { secretParamValues } from '../auth/oauthParams'
import { isPlainObject, parseJSON } from '../dataUtils'
import { isFileRow, parseRows } from '../request/rows'
import { USERINFO_END, splitUserinfo } from '../request/urlUserinfo'
import { textBody } from '../response/response'
import { isSecretHeader, isSensitiveName } from '../secrets/sensitiveNames'
import { isSecretEntry } from '../variables/variableScopes'
import { PLACEHOLDER_OPEN } from '../variables/placeholders'

const MASK = '{{redacted}}'

const BODY_EXCERPT_BYTES = 4096
const REQUEST_BODY_BYTES = 6144
const SHAPE_DEPTH = 6
const SHAPE_KEYS = 40
const ROW_BODIES = ['form', 'multipart']
const BODY_BINARY = 'binary'

const isTemplate = (value) => String(value).includes(PLACEHOLDER_OPEN)

const maskedValue = (name, value, isSecret = isSensitiveName) => (isSecret(name) && !isTemplate(value) && value !== '' ? MASK : value)

const excerpt = (text, limit) => (text.length > limit ? `${text.slice(0, limit)}\n[truncated]` : text)

const describedRow = (isSecret) => (row) => (
  isFileRow(row) ? { key: row.key, file: row.fileName || '' } : { key: row.key, value: maskedValue(row.key, row.value, isSecret) }
)

function maskedRows(raw, isSecret = isSensitiveName) {
  return parseRows(raw)
    .filter((row) => row.enabled !== false && row.key)
    .map(describedRow(isSecret))
}

function maskedPairs(text) {
  const params = new URLSearchParams(text)
  return [...params].map(([name, value]) => [name, maskedValue(name, value)])
}

function maskedUserinfo(url) {
  const parts = splitUserinfo(url)
  if (parts === null || parts.userinfo === '' || isTemplate(parts.userinfo)) return url
  return parts.head + MASK + USERINFO_END + parts.tail
}

export function maskedUrl(rawUrl) {
  const url = maskedUserinfo(rawUrl)
  const hashAt = url.indexOf('#')
  const withoutHash = hashAt === -1 ? url : url.slice(0, hashAt)
  const queryAt = withoutHash.indexOf('?')
  if (queryAt === -1) return withoutHash
  const query = maskedPairs(withoutHash.slice(queryAt + 1)).map(([name, value]) => `${name}=${value}`).join('&')
  return `${withoutHash.slice(0, queryAt)}?${query}`
}

function maskedLeaves(node) {
  if (Array.isArray(node)) return node.map(maskedLeaves)
  if (isPlainObject(node)) return Object.fromEntries(Object.entries(node).map(([name, value]) => [name, maskedLeaves(value)]))
  return node === null || isTemplate(node) ? node : MASK
}

function maskedTree(node) {
  if (Array.isArray(node)) return node.map(maskedTree)
  if (!isPlainObject(node)) return node
  return Object.fromEntries(Object.entries(node).map(([name, value]) => [name, isSensitiveName(name) ? maskedLeaves(value) : maskedTree(value)]))
}

function shapeOf(node, depth = 0) {
  if (node === null) return 'null'
  if (Array.isArray(node)) {
    return depth >= SHAPE_DEPTH ? 'array' : { array: node.length, of: node.length > 0 ? shapeOf(node[0], depth + 1) : 'unknown' }
  }
  if (isPlainObject(node)) {
    if (depth >= SHAPE_DEPTH) return 'object'
    return Object.fromEntries(Object.keys(node).slice(0, SHAPE_KEYS).map((name) => [name, shapeOf(node[name], depth + 1)]))
  }
  return typeof node
}

function parsedJson(text) {
  const parsed = parseJSON(text, null)
  return parsed !== null && typeof parsed === 'object' ? parsed : undefined
}

function describedFile(body) {
  const file = parsedJson(body)
  return { file: file?.fileName || '', contentType: file?.contentType || '' }
}

function describeBody(request) {
  const body = request.body || ''
  if (request.graphqlQuery) return { graphqlQuery: excerpt(request.graphqlQuery, REQUEST_BODY_BYTES) }
  if (!body.trim()) return ''
  if (ROW_BODIES.includes(request.bodyType)) return maskedRows(body)
  if (request.bodyType === BODY_BINARY) return describedFile(body)
  const json = parsedJson(body)
  if (json !== undefined) return excerpt(JSON.stringify(maskedTree(json), null, 2), REQUEST_BODY_BYTES)
  return excerpt(body, REQUEST_BODY_BYTES)
}

export function describeRequest(request) {
  return {
    name: request.name,
    method: request.method,
    url: maskedUrl(request.url),
    headers: maskedRows(request.headers, isSecretHeader),
    bodyType: request.bodyType,
    body: describeBody(request),
    authType: request.auth?.type || 'none',
    description: request.description || '',
  }
}

function describeResponseBody(response, includeValues) {
  const text = textBody(response)
  const json = parsedJson(text)
  if (!includeValues) {
    return json === undefined ? { notJson: true, bytes: text.length } : { shape: shapeOf(json) }
  }
  if (json !== undefined) return excerpt(JSON.stringify(maskedTree(json), null, 2), BODY_EXCERPT_BYTES)
  return excerpt(text, BODY_EXCERPT_BYTES)
}

const responseHeaders = (response) => (response.headers || []).map(({ key, value }) => ({ key, value: maskedValue(key, value, isSecretHeader) }))

export function describeResponse(response, includeValues) {
  if (!response) return null
  return {
    status: response.status,
    error: response.error || '',
    durationMs: response.durationMs,
    contentType: response.contentType || '',
    headers: responseHeaders(response),
    body: response.error ? excerpt(response.body || '', BODY_EXCERPT_BYTES) : describeResponseBody(response, includeValues),
  }
}

const authSecrets = (auth) => (isPlainObject(auth) ? [...authSecretValues(auth), ...secretParamValues(auth.oauth2)] : [])

export const requestSecrets = (request, lineage = []) => [request.auth, ...lineage.map(({ settings }) => settings.auth)].flatMap(authSecrets)

export function variableSecrets(resolved) {
  return Array.from(resolved)
    .filter(([name, entry]) => isSecretEntry(name, entry))
    .map(([, entry]) => entry.value)
    .filter(Boolean)
}

export const variableNames = (resolved) => Array.from(resolved.keys())
