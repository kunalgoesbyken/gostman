import IMPORT_LIMITS from '../../../../../importer/limits.json'
import { ENCODING_BASE64, ENCODING_UTF8, base64ByteLength } from '../base64'
import { isPlainObject, parseJSON, stringOr } from '../dataUtils'
import { formatBytes } from '../byteSize'
import { EXAMPLES_TEXT } from './examplesText'
import { MEGABYTE, utf8ByteLength } from '../byteUnits'

export const { maxExamples: MAX_EXAMPLES } = IMPORT_LIMITS
const MAX_BODY_BYTES = 2 * MEGABYTE
const { maxExampleNameChars: MAX_NAME_LENGTH } = IMPORT_LIMITS
const DEFAULT_STATUS = 200
const UNSAVED_HEADERS = ['set-cookie', 'authorization', 'proxy-authenticate', 'www-authenticate']

const toHeader = (raw) => ({ key: stringOr(raw?.key), value: stringOr(raw?.value) })

const isShareableHeader = (header) => !UNSAVED_HEADERS.includes(header.key.trim().toLowerCase())

const toHeaders = (raw) => (Array.isArray(raw) ? raw.map(toHeader).filter(isShareableHeader) : [])

const isStored = (raw) => isPlainObject(raw) && typeof raw.id === 'string' && raw.id !== ''

const toExample = (raw) => ({
  id: raw.id,
  name: stringOr(raw.name),
  status: Number.isInteger(raw.status) ? raw.status : DEFAULT_STATUS,
  headers: toHeaders(raw.headers),
  body: stringOr(raw.body),
  bodyEncoding: raw.bodyEncoding === ENCODING_BASE64 ? ENCODING_BASE64 : ENCODING_UTF8,
  contentType: stringOr(raw.contentType),
  isDefault: raw.isDefault === true,
})

export function parseExamples(json) {
  const stored = parseJSON(json, [])
  return Array.isArray(stored) ? stored.filter(isStored).map(toExample) : []
}

export const serializeExamples = (examples) => (examples.length > 0 ? JSON.stringify(examples) : '')

export const sanitizeExamples = (json) => serializeExamples(parseExamples(json).slice(0, MAX_EXAMPLES))

export const canSaveAsExample = (response) => Boolean(response) && !response.error && !response.incomplete && !response.protocol

export const isBinaryExample = (example) => example.bodyEncoding === ENCODING_BASE64

export const exampleSize = (example) => (
  isBinaryExample(example) ? base64ByteLength(example.body) : utf8ByteLength(example.body)
)

const namesStatus = (example) => example.name === String(example.status) || example.name.startsWith(`${example.status} `)

export const exampleLabel = (example) => (namesStatus(example) ? example.name : `${example.status} ${example.name}`)

export const servedByDefault = (examples) => examples.find((example) => example.isDefault) || examples[0]

function withinBodyLimit(example) {
  const size = exampleSize(example)
  if (size <= MAX_BODY_BYTES) return example
  throw new Error(EXAMPLES_TEXT.bodyTooLarge(formatBytes(size), formatBytes(MAX_BODY_BYTES)))
}

export const cleanExampleName = (name, fallback) => stringOr(name).trim().slice(0, MAX_NAME_LENGTH) || fallback

export function exampleFromResponse(response, name) {
  return withinBodyLimit({
    id: crypto.randomUUID(),
    name: cleanExampleName(name, response.status),
    status: response.statusCode,
    headers: toHeaders(response.headers),
    body: response.body,
    bodyEncoding: response.bodyEncoding === ENCODING_BASE64 ? ENCODING_BASE64 : ENCODING_UTF8,
    contentType: response.contentType,
    isDefault: false,
  })
}

export function withExample(examples, example) {
  if (examples.length >= MAX_EXAMPLES) {
    throw new Error(EXAMPLES_TEXT.tooMany(MAX_EXAMPLES))
  }
  return [...examples, { ...example, isDefault: examples.length === 0 }]
}

const mapExample = (examples, id, update) => examples.map((example) => (example.id === id ? update(example) : example))

export const renameExample = (examples, id, name) => mapExample(examples, id, (example) => ({ ...example, name }))

export const withExampleBody = (examples, id, body) => mapExample(examples, id, (example) => withinBodyLimit({ ...example, body }))

export const withDefaultExample = (examples, id) => examples.map((example) => ({ ...example, isDefault: example.id === id }))

export const withoutExample = (examples, id) => examples.filter((example) => example.id !== id)
