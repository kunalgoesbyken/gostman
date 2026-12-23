import { base64ToBytes, textToBase64 } from '../base64'
import { MCP_OK, MCP_PROTOCOL } from '../mcp/mcp'
import { withoutBom } from '../json/bom'
import { isLinesType, looksLikeLines, readLines } from '../json/jsonLines'
import { LARGE_BODY_CHARS } from './largeText'
import { ERROR_TITLES_TEXT } from './responseText'

const ENCODING_BASE64 = 'base64'
const FALLBACK_MIME = 'application/octet-stream'
const FALLBACK_FILE_NAME = 'response'
const UNSAFE_FILE_NAME_CHARACTERS = /[\/:*?"<>|]/g
const JSON_START = /^\s*[[{]/
const JSON_TYPE = 'application/json'
const JSON_LABEL = 'json'
const GRPC_PROTOCOL = 'grpc'
const GRPC_OK = 0

const HTML_TYPES = ['text/html', 'application/xhtml+xml']
export const XML_TYPES = ['text/xml', 'application/xml', 'application/soap+xml']
const SCRIPTABLE_IMAGE = 'image/svg+xml'

const FILE_EXTENSIONS = {
  'application/json': 'json',
  'application/pdf': 'pdf',
  'application/xml': 'xml',
  'application/zip': 'zip',
  'image/gif': 'gif',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/svg+xml': 'svg',
  'image/webp': 'webp',
  'text/css': 'css',
  'text/csv': 'csv',
  'text/html': 'html',
  'text/javascript': 'js',
  'text/plain': 'txt',
  'text/xml': 'xml',
}

const ERROR_TITLES = ERROR_TITLES_TEXT

export { ERROR_TITLES }

export const BODY_KINDS = {
  EMPTY: 'empty',
  JSON: 'json',
  XML: 'xml',
  HTML: 'html',
  TEXT: 'text',
  IMAGE: 'image',
  PDF: 'pdf',
  AUDIO: 'audio',
  VIDEO: 'video',
  BINARY: 'binary',
  UNDECODABLE: 'undecodable',
}

export const TEXT_KINDS = [BODY_KINDS.JSON, BODY_KINDS.XML, BODY_KINDS.HTML, BODY_KINDS.TEXT]

export const RESTRICTED_ERROR = 'restricted'

export const isRestrictedResponse = (response) => response?.error === RESTRICTED_ERROR

export function failureResponse(kind, message) {
  return {
    status: 'Error',
    statusCode: 0,
    headers: [],
    cookies: [],
    body: message,
    bodyEncoding: 'utf8',
    contentType: '',
    size: 0,
    durationMs: 0,
    url: '',
    truncated: false,
    error: kind,
  }
}

export const isBase64 = (response) => response.bodyEncoding === ENCODING_BASE64

const MAX_CACHED_BODIES = 2

const decodability = new WeakMap()
const recentBodies = []

function decodeBase64(body) {
  try {
    return base64ToBytes(body)
  } catch {
    return null
  }
}

const encodeText = (text) => new TextEncoder().encode(text)

function bytesOf(response) {
  const cached = recentBodies.find((entry) => entry.response === response)
  if (cached) return cached.bytes
  const bytes = isBase64(response) ? decodeBase64(response.body) : encodeText(response.body)
  recentBodies.unshift({ response, bytes })
  recentBodies.splice(MAX_CACHED_BODIES)
  return bytes
}

export function hasUndecodableBody(response) {
  if (!isBase64(response) || !response.body) return false
  if (!decodability.has(response)) decodability.set(response, bytesOf(response) === null)
  return decodability.get(response)
}

export function textBody(response) {
  if (!response || response.error || isBase64(response)) return ''
  return response.body
}

export function lineCount(text) {
  if (text === '') return 0
  const breaks = text.split('\n').length - 1
  return text.endsWith('\n') ? breaks : breaks + 1
}

export const looksLikeJson = (text) => JSON_START.test(text)

export function parseJsonBody(text) {
  if (!looksLikeJson(text)) return null
  try {
    return JSON.parse(withoutBom(text))
  } catch {
    return null
  }
}

const hasJsonLabel = (contentType) => contentType.includes(JSON_LABEL)

function hasJsonBody({ body, contentType }) {
  if (!looksLikeJson(body)) return false
  return body.length > LARGE_BODY_CHARS ? hasJsonLabel(contentType) : parseJsonBody(body) !== null
}

function mediaKind(contentType) {
  if (contentType.startsWith('image/')) return BODY_KINDS.IMAGE
  if (contentType.startsWith('audio/')) return BODY_KINDS.AUDIO
  if (contentType.startsWith('video/')) return BODY_KINDS.VIDEO
  if (contentType === 'application/pdf') return BODY_KINDS.PDF
  return null
}

const linesByResponse = new WeakMap()

function readResponseLines(response) {
  if (response.error || isBase64(response) || !response.body) return null
  if (!isLinesType(response.contentType) && (hasJsonBody(response) || !looksLikeLines(response.body))) return null
  const lines = readLines(response.body)
  return lines.count > 0 && lines.count >= lines.skipped.length ? lines : null
}

export function linesOf(response) {
  if (!linesByResponse.has(response)) linesByResponse.set(response, readResponseLines(response))
  return linesByResponse.get(response)
}

function textKind(response) {
  if (hasJsonBody(response) || linesOf(response)) return BODY_KINDS.JSON
  if (XML_TYPES.includes(response.contentType)) return BODY_KINDS.XML
  if (HTML_TYPES.includes(response.contentType)) return BODY_KINDS.HTML
  return BODY_KINDS.TEXT
}

export function bodyKind(response) {
  if (!response.body) return BODY_KINDS.EMPTY
  if (hasUndecodableBody(response)) return BODY_KINDS.UNDECODABLE
  const media = mediaKind(response.contentType)
  if (media) return media
  if (isBase64(response)) return BODY_KINDS.BINARY
  return textKind(response)
}

function shownType(response) {
  const declared = response.contentType
  if (response.error || hasJsonLabel(declared)) return declared
  return bodyKind(response) === BODY_KINDS.JSON ? JSON_TYPE : declared
}

export const bodyBytes = (response) => bytesOf(response) ?? encodeText(response.body)

export function bodyBase64(response) {
  return isBase64(response) ? response.body : textToBase64(response.body)
}

export const sentFileName = (sent) => `request-body.${FILE_EXTENSIONS[sent.contentType] || (isBase64(sent) ? 'bin' : 'txt')}`

export function mimeType(response) {
  return response.contentType || FALLBACK_MIME
}

export const isScriptableImage = (response) => mimeType(response) === SCRIPTABLE_IMAGE

export const dataUrl = (response) => `data:${mimeType(response)};base64,${bodyBase64(response)}`

function lastPathSegment(url) {
  try {
    const segments = new URL(url).pathname.split('/').filter(Boolean)
    return decodeURIComponent(segments.pop() || '')
  } catch {
    return ''
  }
}

export function downloadName(response) {
  const name = lastPathSegment(response.url).replace(UNSAFE_FILE_NAME_CHARACTERS, '_') || FALLBACK_FILE_NAME
  const extension = FILE_EXTENSIONS[shownType(response)]
  if (!extension || name.toLowerCase().endsWith(`.${extension}`)) return name
  return `${name}.${extension}`
}

export const httpStatusOf = (response) => (response.protocol ? 0 : response.statusCode || 0)

const grpcVariant = (statusCode) => (statusCode === GRPC_OK ? 'success' : 'clientError')
const mcpVariant = (status) => (status === MCP_OK ? 'success' : 'clientError')

export function statusVariant({ statusCode, status, protocol }) {
  if (protocol === GRPC_PROTOCOL) return grpcVariant(statusCode)
  if (protocol === MCP_PROTOCOL) return mcpVariant(status)
  if (statusCode >= 500) return 'serverError'
  if (statusCode >= 400) return 'clientError'
  if (statusCode >= 300) return 'redirect'
  if (statusCode >= 200) return 'success'
  return 'default'
}

export function findHeader(headers, name) {
  const wanted = name.toLowerCase()
  const match = (headers || []).find((header) => header.key.toLowerCase() === wanted)
  return match ? match.value : null
}
