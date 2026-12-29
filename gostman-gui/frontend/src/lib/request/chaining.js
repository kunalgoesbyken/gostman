import { CHAINING_TEXT } from './chainingText'
import { isPlainObject, parseJSON, stringOr } from '../dataUtils'
import { withoutBom } from '../json/bom'
import { exactValue, parseExact } from '../json/exactJson'
import { queryExactJson } from '../json/jsonPath'
import { findHeader, textBody } from '../response/response'
import { SCOPE_ENVIRONMENT, SCOPE_SESSION } from '../scripting/scopes'
import { isVariableName } from './validation'
import { SOURCE_BODY, SOURCE_HEADER, SOURCE_STATUS } from './valueSources'

const SOURCE_COOKIE = 'cookie'

export const EXTRACTOR_SOURCES = [
  { value: SOURCE_BODY, get label() { return CHAINING_TEXT.sources.body }, hint: '$.data.token' },
  { value: SOURCE_HEADER, get label() { return CHAINING_TEXT.sources.header }, hint: 'Location' },
  { value: SOURCE_COOKIE, get label() { return CHAINING_TEXT.sources.cookie }, hint: 'session' },
  { value: SOURCE_STATUS, get label() { return CHAINING_TEXT.sources.status }, hint: '' },
]

export const BLANK_EXTRACTOR = { name: '', source: SOURCE_BODY, expression: '', enabled: true }

const SOURCE_VALUES = EXTRACTOR_SOURCES.map((source) => source.value)

export const EXTRACTOR_SCOPES = [SCOPE_SESSION, SCOPE_ENVIRONMENT]

export const defaultExtractScope = (workspacePath) => (workspacePath ? SCOPE_SESSION : SCOPE_ENVIRONMENT)

const parsedBodies = new WeakMap()

const found = (value) => ({ value })
const missing = (reason) => ({ reason })

const toExtractor = (raw) => ({
  name: stringOr(raw.name),
  source: SOURCE_VALUES.includes(raw.source) ? raw.source : SOURCE_BODY,
  expression: stringOr(raw.expression),
  enabled: raw.enabled !== false,
  ...(EXTRACTOR_SCOPES.includes(raw.scope) && { scope: raw.scope }),
})

export function parseExtractors(json) {
  const parsed = parseJSON(json, [])
  return Array.isArray(parsed) ? parsed.filter(isPlainObject).map(toExtractor) : []
}

export const serializeExtractors = (extractors) => (extractors.length > 0 ? JSON.stringify(extractors) : '')

export const isBlankExtractor = (extractor) => (
  extractor.name === '' && extractor.expression === '' && extractor.source === SOURCE_BODY
)

function parseBody(response) {
  const text = textBody(response)
  if (text.trim() === '') return missing(response.body ? CHAINING_TEXT.binaryBody : CHAINING_TEXT.emptyBody)
  try {
    const clean = withoutBom(text)
    const json = JSON.parse(clean)
    let exact
    return { json, readExact: () => (exact ??= parseExact(clean)) }
  } catch {
    return missing(response.truncated || response.incomplete ? CHAINING_TEXT.cutOff : CHAINING_TEXT.notJson)
  }
}

function jsonBody(response) {
  if (!parsedBodies.has(response)) parsedBodies.set(response, parseBody(response))
  return parsedBodies.get(response)
}

export function evaluateJsonPath(json, path, readExact) {
  try {
    return { value: queryExactJson(path, json, readExact) }
  } catch (error) {
    return { error: error.message }
  }
}

function fromBody(response, path) {
  if (path === '') return missing(CHAINING_TEXT.enterPath)
  const body = jsonBody(response)
  if (body.reason) return body
  const { value: match, error } = evaluateJsonPath(body.json, path, body.readExact)
  if (error) return missing(CHAINING_TEXT.invalidPath(error))
  if (match === undefined) return missing(CHAINING_TEXT.noMatch)
  if (match === null) return missing(CHAINING_TEXT.matchedNull)
  return found(exactValue(match))
}

function fromHeader(response, name) {
  if (name === '') return missing(CHAINING_TEXT.enterHeader)
  const value = findHeader(response.headers, name)
  return value === null ? missing(CHAINING_TEXT.noHeader(name)) : found(value)
}

function fromCookie(response, name) {
  if (name === '') return missing(CHAINING_TEXT.enterCookie)
  const cookie = (response.cookies || []).find((candidate) => candidate.name === name)
  return cookie ? found(cookie.value) : missing(CHAINING_TEXT.noCookie(name))
}

const READERS = {
  [SOURCE_BODY]: fromBody,
  [SOURCE_HEADER]: fromHeader,
  [SOURCE_COOKIE]: fromCookie,
  [SOURCE_STATUS]: (response) => found(response.statusCode),
}

export const isUsableResponse = (response) => Boolean(response && !response.error)

export const readsBodyPath = (extractor) => (
  extractor.source === SOURCE_BODY && isVariableName(extractor.name) && extractor.expression.trim() !== ''
)

export function evaluateExtractor(extractor, response) {
  if (!isVariableName(extractor.name)) {
    return missing(extractor.name === '' ? CHAINING_TEXT.nameVariable : CHAINING_TEXT.badVariableName)
  }
  return READERS[extractor.source](response, extractor.expression.trim())
}

export const enabledExtractors = (extractors) => extractors.filter((candidate) => candidate.enabled)

export const evaluateExtractors = (extractors, response) => extractors.map((extractor) => evaluateExtractor(extractor, response))

export function writesFrom(extractors, outcomes, fallbackScope) {
  const writes = Object.fromEntries(EXTRACTOR_SCOPES.map((scope) => [scope, {}]))
  extractors.forEach((extractor, index) => {
    if (!outcomes[index].reason) writes[extractor.scope || fallbackScope][extractor.name] = outcomes[index].value
  })
  return writes
}

export function extractionOf(extractors, outcomes, fallbackScope) {
  const writes = writesFrom(extractors, outcomes, fallbackScope)
  const written = Object.fromEntries(Object.entries(writes).map(([scope, values]) => [scope, Object.keys(values)]))
  const missed = extractors.flatMap((extractor, index) => (outcomes[index].reason ? [{ name: extractor.name, scope: extractor.scope || fallbackScope, reason: outcomes[index].reason }] : []))
  return { writes, written, missed }
}

export function extractOutcome(extractors, response, fallbackScope) {
  const enabled = enabledExtractors(extractors)
  return extractionOf(enabled, evaluateExtractors(enabled, response), fallbackScope)
}

export function extractVariables(extractors, response) {
  const variables = {}
  for (const extractor of enabledExtractors(extractors)) {
    const result = evaluateExtractor(extractor, response)
    if (!result.reason) variables[extractor.name] = result.value
  }
  return variables
}
