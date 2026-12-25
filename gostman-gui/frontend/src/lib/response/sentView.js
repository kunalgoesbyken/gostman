import { isPlainObject } from '../dataUtils'
import { compareText } from '../i18n/format'
import { BODY_FORM, BODY_MULTIPART, BODY_NONE } from '../request/body'
import { GRAPHQL_METHOD } from '../request/request'
import { isFileRow, isSentRow, parseRows } from '../request/rows'
import { hostOf, paramsOf } from './sentUrl'
import { RESPONSE_TEXT } from './responseText'
import { ENCODING_BASE64, ENCODING_UTF8 } from '../base64'

const MAX_ROWS = 200
const MAX_CELL = 4096
const MAX_URL = 8192
const KIND_TEXT = 'text'
const KIND_FILE = 'file'
const KIND_PARTS = 'parts'
const KIND_NONE = 'none'
const SOURCE_RECORDED = 'recorded'
const SOURCE_AUTHORED = 'authored'

const TEXT = RESPONSE_TEXT.request

const textOf = (value, limit = MAX_CELL) => (typeof value === 'string' ? value.slice(0, limit) : '')

const countOf = (value) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0)

const listOf = (value) => (Array.isArray(value) ? value.filter(isPlainObject).slice(0, MAX_ROWS) : [])

const headerOf = (header) => ({ key: textOf(header.key), value: textOf(header.value), masked: header.masked === true })

const partOf = (part) => ({
  name: textOf(part.name),
  value: textOf(part.value),
  fileName: textOf(part.fileName),
  contentType: textOf(part.contentType),
  size: countOf(part.size),
})

function recordedBody(request) {
  const { body, file } = request
  if (typeof file === 'string' && file !== '') {
    return { kind: KIND_FILE, name: textOf(file), size: countOf(body?.size), contentType: textOf(body?.contentType) }
  }
  if (Array.isArray(request.parts) && request.parts.length > 0) return { kind: KIND_PARTS }
  if (!isPlainObject(body)) return { kind: KIND_NONE }
  return {
    kind: KIND_TEXT,
    text: textOf(body.body, Infinity),
    encoding: body.bodyEncoding === ENCODING_BASE64 ? ENCODING_BASE64 : ENCODING_UTF8,
    contentType: textOf(body.contentType),
    size: countOf(body.size),
    truncated: body.truncated === true,
  }
}

function fromRecorded(request) {
  const url = textOf(request.url, MAX_URL)
  return {
    source: SOURCE_RECORDED,
    method: textOf(request.method),
    url,
    host: hostOf(url),
    params: paramsOf(url).slice(0, MAX_ROWS),
    headers: listOf(request.headers).map(headerOf),
    auth: textOf(request.auth),
    environment: textOf(request.environment),
    body: recordedBody(request),
    parts: listOf(request.parts).map(partOf),
    omitted: countOf(request.omitted),
  }
}

const rowsOf = (json) => parseRows(json).filter(isSentRow).slice(0, MAX_ROWS)

function authoredBody(request) {
  if (request.method === GRAPHQL_METHOD) return { kind: KIND_TEXT, text: request.graphqlQuery || '', encoding: ENCODING_UTF8, contentType: '', size: 0, truncated: false }
  if (request.bodyType === BODY_NONE || !request.body) return { kind: KIND_NONE }
  if (request.bodyType === BODY_FORM) {
    const text = rowsOf(request.body).map((row) => `${row.key}=${row.value}`).join('&')
    return { kind: KIND_TEXT, text, encoding: ENCODING_UTF8, contentType: '', size: 0, truncated: false }
  }
  if (request.bodyType === BODY_MULTIPART) return { kind: KIND_PARTS }
  return { kind: KIND_TEXT, text: request.body, encoding: ENCODING_UTF8, contentType: '', size: 0, truncated: false }
}

function authoredParts(request) {
  if (request.bodyType !== BODY_MULTIPART) return []
  return rowsOf(request.body).map((row) => ({
    name: textOf(row.key),
    value: isFileRow(row) ? '' : textOf(row.value),
    fileName: isFileRow(row) ? textOf(row.fileName) : '',
    contentType: textOf(row.contentType),
    size: 0,
  }))
}

function fromAuthored(request) {
  const url = textOf(request.url, MAX_URL)
  return {
    source: SOURCE_AUTHORED,
    method: textOf(request.method),
    url,
    host: hostOf(url),
    params: paramsOf(url).slice(0, MAX_ROWS),
    headers: rowsOf(request.headers).map((row) => ({ key: textOf(row.key), value: textOf(row.value), masked: false })),
    auth: textOf(request.auth?.type),
    environment: '',
    body: authoredBody(request),
    parts: authoredParts(request),
    omitted: 0,
  }
}

const isRecorded = (request) => isPlainObject(request) && typeof request.url === 'string' && request.url !== ''

export function sentViewOf(response, authored) {
  if (isRecorded(response?.request)) return fromRecorded(response.request)
  if (isPlainObject(authored) && typeof authored.url === 'string' && authored.url !== '') return fromAuthored(authored)
  return null
}

export const hasBodyText = (view) => view.body.kind === KIND_TEXT && view.body.text !== ''

export const SENT_BODY = { TEXT: KIND_TEXT, FILE: KIND_FILE, PARTS: KIND_PARTS, NONE: KIND_NONE }

export const isAuthored = (view) => view.source === SOURCE_AUTHORED

const headerLine = ({ key, value }) => `${key}: ${value}`

const partLine = (part) => (part.fileName ? `${part.name}: ${TEXT.fileField({ name: part.fileName, size: part.size })}` : `${part.name}: ${part.value}`)

function section(title, lines) {
  return lines.length === 0 ? [] : ['', title, ...lines]
}

export function requestText(view) {
  if (!view) return TEXT.notRecorded
  const facts = [
    `${view.method} ${view.url}`,
    view.environment && `${TEXT.environment}: ${view.environment}`,
    `${TEXT.auth}: ${view.auth || TEXT.authNone}`,
  ].filter(Boolean)
  const bodyLines = { [KIND_TEXT]: [view.body.text], [KIND_FILE]: [view.body.name] }[view.body.kind] ?? []
  return [
    ...facts,
    ...section(TEXT.queryTitle, view.params.map(({ key, value }) => `${key}: ${value}`)),
    ...section(TEXT.headersTitle, view.headers.map(headerLine).sort(compareText)),
    ...section(TEXT.partsTitle, view.parts.map(partLine)),
    ...section(TEXT.bodyTitle, bodyLines.filter((line) => line !== '')),
  ].join('\n')
}
