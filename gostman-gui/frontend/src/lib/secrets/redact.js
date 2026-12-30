import { bytesToBase64 } from '../base64'
import { utf8ByteLength } from '../byteUnits'

const SCRUB_LABEL = 'secret'
const MIN_SECRET_LENGTH = 3
const WHOLE_TOKEN_BELOW = 8
const WORD_SYMBOL = /[\p{L}\p{Nd}]/u
const GO_SPACE = /^[\t-\r\u0085\p{Z}]+|[\t-\r\u0085\p{Z}]+$/gu
const LITERALS = new Set(['true', 'false', 'null', 'undefined'])
const ALIGNMENTS = 3
const BITS_PER_BYTE = 8
const BITS_PER_SYMBOL = 6
const PADDING = '='
const STRICT_RESERVED = ["!", "'", '(', ')', '*']
const ENCODED_SPACE = '%20'
const FORM_SPACE = '+'
const HTML_ESCAPES = [['<', '\\u003c'], ['>', '\\u003e'], ['&', '\\u0026']]
const URL_ALPHABET = [['+', '-'], ['/', '_']]
const LINE_SEPARATOR_ESCAPES = [['\u2028', '\\u2028'], ['\u2029', '\\u2029']]
const LINE_BREAKS = ['\r\n', '\n', '\r', '\\r\\n', '\\n', '\\r']
const BREAKS = new RegExp(LINE_BREAKS.map((lineBreak) => lineBreak.replace(/\\/g, '\\\\')).join('|'), 'g')

const encoder = new TextEncoder()

const replaceAll = (text, pairs) => pairs.reduce((result, [from, to]) => result.split(from).join(to), text)

const percentOf = (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`

const HEX_DIGITS = '0123456789abcdefABCDEF'

const isHex = (character) => character !== '' && HEX_DIGITS.includes(character)

function lowerEscapes(text) {
  let result = ''
  for (let index = 0; index < text.length; index += 1) {
    const isEscape = text[index] === '%' && isHex(text[index + 1] || '') && isHex(text[index + 2] || '')
    result += isEscape ? `%${text.slice(index + 1, index + 3).toLowerCase()}` : text[index]
    if (isEscape) index += 2
  }
  return result
}

function percentEncoded(value) {
  let component
  let path
  try {
    component = encodeURIComponent(value)
    path = encodeURI(value)
  } catch {
    return []
  }
  const strict = replaceAll(component, STRICT_RESERVED.map((character) => [character, percentOf(character)]))
  const form = strict.split(ENCODED_SPACE).join(FORM_SPACE)
  return [component, strict, form, path].flatMap((encoded) => [encoded, lowerEscapes(encoded)])
}

function jsonEscaped(value) {
  const plain = replaceAll(JSON.stringify(value).slice(1, -1), LINE_SEPARATOR_ESCAPES)
  return [plain, replaceAll(plain, HTML_ESCAPES), plain.split('/').join('\\/')]
}

const unpadded = (encoded) => encoded.split(PADDING).join('')

function embedded(bytes, offset) {
  const shifted = new Uint8Array(offset + bytes.length)
  shifted.set(bytes, offset)
  const start = Math.ceil((BITS_PER_BYTE * offset) / BITS_PER_SYMBOL)
  const end = Math.floor((BITS_PER_BYTE * shifted.length) / BITS_PER_SYMBOL)
  return unpadded(bytesToBase64(shifted)).slice(start, end)
}

function base64Encoded(value) {
  const bytes = encoder.encode(value)
  const standard = [bytesToBase64(bytes), ...Array.from({ length: ALIGNMENTS }, (_, offset) => embedded(bytes, offset))]
  return [...standard, ...standard.map((encoded) => replaceAll(encoded, URL_ALPHABET))]
}

const isSecret = (value) => utf8ByteLength(value) >= MIN_SECRET_LENGTH && !LITERALS.has(value.toLowerCase())

const isWholeToken = (form) => utf8ByteLength(form) < WHOLE_TOKEN_BELOW

const asVariants = (texts, wrapped) => texts.map((text) => ({ text, wrapped }))

const variants = (value) => [{ text: value, wrapped: false }, ...asVariants(percentEncoded(value), false), ...asVariants(jsonEscaped(value), false), ...asVariants(base64Encoded(value), true)]
  .filter(({ text }) => utf8ByteLength(text) >= (text === value ? MIN_SECRET_LENGTH : WHOLE_TOKEN_BELOW))

const marker = (label) => `{{${label}}}`

function labelledForms(secrets) {
  const seen = new Set()
  const forms = []
  for (const { label, value } of secrets) {
    const trimmed = String(value).replace(GO_SPACE, '')
    if (!isSecret(trimmed) || seen.has(trimmed)) continue
    seen.add(trimmed)
    const listed = new Set()
    for (const { text, wrapped } of variants(trimmed)) {
      if (!listed.has(text)) forms.push({ form: text, label, whole: isWholeToken(text), wrapped })
      listed.add(text)
    }
  }
  return forms
}

const formsOf = (secrets) => labelledForms(secrets.map((value) => ({ label: SCRUB_LABEL, value })))

const firstSymbol = (text) => Array.from(text.slice(0, 2))[0]

const lastSymbol = (text) => Array.from(text.slice(-2)).at(-1)

const isWordSymbol = (symbol) => symbol !== undefined && WORD_SYMBOL.test(symbol)

function standsAlone(text, { form, whole }, start, end) {
  if (!whole) return true
  const gluedBefore = isWordSymbol(firstSymbol(form)) && isWordSymbol(lastSymbol(text.slice(Math.max(0, start - 2), start)))
  const gluedAfter = isWordSymbol(lastSymbol(form)) && isWordSymbol(firstSymbol(text.slice(end, end + 2)))
  return !gluedBefore && !gluedAfter
}

function withoutBreaks(text) {
  const cutAt = []
  const removedBy = []
  let removed = 0
  const joined = text.replace(BREAKS, (found, index) => {
    cutAt.push(index - removed)
    removed += found.length
    removedBy.push(removed)
    return ''
  })
  if (cutAt.length === 0) return null
  const originOf = (offset) => {
    let low = 0
    let high = cutAt.length
    while (low < high) {
      const middle = (low + high) >> 1
      if (cutAt[middle] <= offset) low = middle + 1
      else high = middle
    }
    return offset + (low === 0 ? 0 : removedBy[low - 1])
  }
  return { text: joined, originOf }
}

function occurrences(text, wanted, originOf = (offset) => offset) {
  const found = []
  for (let start = text.indexOf(wanted.form); start !== -1; start = text.indexOf(wanted.form, start + 1)) {
    const end = start + wanted.form.length
    if (standsAlone(text, wanted, start, end)) {
      found.push({ start: originOf(start), end: originOf(end - 1) + 1, width: wanted.form.length, label: wanted.label })
    }
  }
  return found
}

function allOccurrences(text, forms) {
  const unbroken = forms.some((form) => form.wrapped) ? withoutBreaks(text) : null
  return forms.flatMap((form) => (
    form.wrapped && unbroken ? occurrences(unbroken.text, form, unbroken.originOf) : occurrences(text, form)
  ))
}

function merged(spans) {
  return spans.sort((first, second) => first.start - second.start).reduce((kept, span) => {
    const last = kept[kept.length - 1]
    if (!last || span.start >= last.end) {
      kept.push({ ...span })
      return kept
    }
    last.end = Math.max(last.end, span.end)
    if (span.width > last.width) Object.assign(last, { width: span.width, label: span.label })
    return kept
  }, [])
}

function scrubWith(text, forms) {
  const spans = merged(allOccurrences(text, forms))
  if (spans.length === 0) return text
  let cleaned = ''
  let position = 0
  for (const span of spans) {
    cleaned += text.slice(position, span.start) + marker(span.label)
    position = span.end
  }
  return cleaned + text.slice(position)
}

export const scrubText = (text, secrets) => scrubWith(text, formsOf(secrets))

export const redactText = (text, labelled) => scrubWith(text, labelledForms(labelled))

export function scrubPrompt(prompt, secrets) {
  const forms = formsOf(secrets)
  return { ...prompt, system: scrubWith(prompt.system, forms), user: scrubWith(prompt.user, forms) }
}
