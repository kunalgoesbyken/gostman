import catalogue from '../../../../../engine/variables.json'
import { PROMPT_PREFIX, argumentOf, engineText, isPromptName, promptTarget, sourceName, splitCall, splitFallback, trimName } from './callNames'
import { ENCODERS } from './encoders'
import { utf8Length } from '../scripting/encoding'
import { isPlainObject, parseJSON } from '../dataUtils'
import { exactText, parseExact } from '../json/exactJson'
import { withoutBom } from '../json/bom'

export const PLACEHOLDER_OPEN = '{{'
export const PLACEHOLDER_CLOSE = '}}'

const PLACEHOLDER_BODY = '[^}]+'

export const PLACEHOLDER_PATTERN = `\\{\\{${PLACEHOLDER_BODY}\\}\\}`
export const PLACEHOLDER_NAMED_PATTERN = `\\{\\{(${PLACEHOLDER_BODY})\\}\\}`

export function* placeholdersIn(text) {
  let start = text.indexOf(PLACEHOLDER_OPEN)
  while (start !== -1) {
    const nameStart = start + PLACEHOLDER_OPEN.length
    const nameEnd = text.indexOf(PLACEHOLDER_CLOSE[0], nameStart)
    if (nameEnd === -1) return
    const isClosed = nameEnd > nameStart && text.startsWith(PLACEHOLDER_CLOSE, nameEnd)
    const end = nameEnd + (isClosed ? PLACEHOLDER_CLOSE.length : 1)
    if (isClosed) yield { whole: text.slice(start, end), inner: text.slice(nameStart, nameEnd), start, end }
    start = text.indexOf(PLACEHOLDER_OPEN, end)
  }
}

export function replacePlaceholders(text, replacement) {
  const parts = []
  let last = 0
  for (const { whole, inner, start, end } of placeholdersIn(text)) {
    parts.push(text.slice(last, start), replacement(whole, inner, start))
    last = end
  }
  return last === 0 ? text : parts.join('') + text.slice(last)
}

const { nesting: MAX_NESTING, expansions: MAX_EXPANSIONS, encodedBytes: MAX_BYTES } = catalogue.limits

const asText = (value) => (typeof value === 'object' ? JSON.stringify(value) : String(value))

const isDefined = (value) => value !== null && value !== undefined

export const variableMap = (variables) => new Map(
  Object.entries(variables).filter(([, value]) => isDefined(value)).map(([name, value]) => [engineText(name), engineText(asText(value))])
)

const writtenVariableMap = (json) => new Map(
  Object.entries(parseExact(withoutBom(json))).filter(([, value]) => isDefined(value)).map(([name, value]) => [engineText(name), engineText(exactText(value))])
)

function readVariableMap(json) {
  if (json.trim() === '') return new Map()
  const parsed = parseJSON(json, null)
  if (!isPlainObject(parsed)) return null
  try {
    return writtenVariableMap(json)
  } catch {
    return variableMap(parsed)
  }
}

let lastParsed = { json: null, variables: null }

export const NO_VARIABLES = new Map()

export function parseVariableMap(json) {
  if (json !== lastParsed.json) lastParsed = { json, variables: readVariableMap(json) }
  return lastParsed.variables
}

const hasPlaceholder = (text) => !placeholdersIn(text).next().done

const variableLookup = (variables, draw) => (written) => {
  const name = engineText(written)
  const text = variables.get(name)
  if (text !== undefined) return { key: name, text }
  const drawn = draw?.(name)
  if (drawn !== undefined) return { key: name, text: drawn }
  if (!isPromptName(name)) return undefined
  const target = promptTarget(name)
  const key = [PROMPT_PREFIX + target, target].find((candidate) => variables.has(candidate))
  return key === undefined ? undefined : { key, text: variables.get(key) }
}

const namedLookup = (valueOf) => (name) => {
  const text = valueOf(name)
  return text === undefined ? undefined : { key: name, text }
}

function nested(key, text, work, filling) {
  if (!hasPlaceholder(text)) return text
  if (filling.includes(key) || filling.length >= MAX_NESTING || work.exceeded || work.spent >= MAX_EXPANSIONS) return undefined
  work.spent += 1
  return fill(text, work, [...filling, key])
}

function resolve(name, work, filling) {
  const found = work.lookup(name)
  const resolved = found && nested(found.key, found.text, work, filling)
  if (resolved !== undefined) return resolved
  const written = splitFallback(name)
  if (written) return withFallback(written, work, filling)
  const call = work.encodes ? splitCall(name) : null
  const encode = call && ENCODERS.get(call.base)
  const argument = call && argumentOf(call)
  if (!encode || argument === '') return undefined
  return encoded(encode, argument, work, filling)
}

function withFallback({ variable, text }, work, filling) {
  const found = work.lookup(variable)
  if (found) return nested(found.key, found.text, work, filling)
  return work.fallbacks ? text : undefined
}

function encoded(encode, argument, work, filling) {
  if (work.encoding >= MAX_NESTING || work.exceeded) return undefined
  work.encoding += 1
  const text = resolve(argument, work, filling)
  work.encoding -= 1
  if (text === undefined) return undefined
  const result = encode(text)
  if (result.length <= MAX_BYTES) return result
  work.exceeded = true
  return undefined
}

function fill(text, work, filling) {
  const parts = []
  let size = 0
  let last = 0
  const add = (part) => {
    parts.push(part)
    size += utf8Length(part)
  }
  for (const { whole, inner, start, end } of placeholdersIn(text)) {
    add(text.slice(last, start))
    add(resolve(trimName(inner), work, filling) ?? whole)
    last = end
    if (size > MAX_BYTES) break
  }
  if (size <= MAX_BYTES) add(text.slice(last))
  if (size > MAX_BYTES) {
    work.exceeded = true
    return undefined
  }
  return parts.join('')
}

const expand = (text, lookup, { encodes, fallbacks }) => fill(text, { lookup, encodes, fallbacks, spent: 0, encoding: 0, exceeded: false }, []) ?? text

export const fillPlaceholders = (text, valueOf, { fallbacks = false } = {}) => expand(text, namedLookup(valueOf), { encodes: false, fallbacks })

export const substitutePlaceholders = (text, variables, draw) => expand(text, variableLookup(variables, draw), { encodes: true, fallbacks: true })

export const placeholderNames = (text) => Array.from(placeholdersIn(text), ({ inner }) => trimName(inner))

export const placeholderSources = (text) => placeholderNames(text).map(sourceName)
