import TOKEN_FORMATS from '../../../../../redact/token_formats.json'
import { isPlainObject } from '../dataUtils'
import { exactEntries, exactObject } from '../json/exactJson'
import { fallbackText } from '../variables/callNames'
import { PLACEHOLDER_OPEN, fillPlaceholders, placeholderNames } from '../variables/placeholders'
import {
  AMBIGUOUS_WORDS,
  CREDENTIAL_NOUNS,
  SENSITIVE_EXACT_NAMES,
  SENSITIVE_WHOLE_WORDS,
  SENSITIVE_WORDS,
  isCredentialScheme,
  isSensitiveName,
  nameWords,
} from './sensitiveNames'
import { SCHEME_SEPARATOR } from '../webAddress'
import { byCodePoint } from './goJson'

const SPANNING_REFERENCE = /\{\{(.*?)\}\}/gsu
const MIN_TOP_LABEL = 2
const OPAQUE_LENGTH = 16
const MIXED_LENGTH = 8
const TOKEN_PREFIXES = TOKEN_FORMATS.flatMap((format) => format.prefixes)
const FILLED_REFERENCE = '0'
const MARK_FIELD = 'secret'
const UNREADABLE_MARKS = { names: new Set(), unreadable: true }
const NO_MARKS = { names: new Set(), unreadable: false }
const USER_INFO = /:\/\/[^/?#]*@/u
const HOST_LABEL = /^[\p{L}\p{Nd}-]+$/u

const wordsOf = (value) => value.split(/\s+/u).filter(Boolean)

const hasTokenPrefix = (word) => TOKEN_PREFIXES.some((prefix) => word.startsWith(prefix))

const isCredentialWord = (word) => {
  const { length } = Array.from(word)
  return hasTokenPrefix(word)
    || length >= OPAQUE_LENGTH
    || (length >= MIXED_LENGTH && /\p{L}/u.test(word) && /\p{Nd}/u.test(word))
}

export const looksLikeCredential = (value) => wordsOf(value).some(isCredentialWord)

export const isFirmName = (name) => {
  const lowered = String(name).toLowerCase()
  return SENSITIVE_EXACT_NAMES.includes(lowered.trim())
    || nameWords(name).some((word) => SENSITIVE_WHOLE_WORDS.includes(word))
    || SENSITIVE_WORDS.some((word) => !AMBIGUOUS_WORDS.includes(word) && lowered.includes(word))
}

const isOnlyReferences = (value) => {
  const rest = value.replace(SPANNING_REFERENCE, (_, inner) => fallbackText(inner))
  return rest !== value && !/[\p{L}\p{Nd}]/u.test(rest)
}

const isHostName = (value) => {
  const labels = value.split('.')
  const top = labels.at(-1)
  return labels.length > 1
    && labels.every((label) => HOST_LABEL.test(label))
    && top.length >= MIN_TOP_LABEL
    && !/\p{Nd}/u.test(top)
}

const isFullAddress = (value) => {
  if (!value.includes(SCHEME_SEPARATOR)) return false
  let parsed
  try {
    parsed = new URL(value.replace(SPANNING_REFERENCE, (_, inner) => fallbackText(inner) || FILLED_REFERENCE))
    decodeURI(parsed.pathname)
  } catch {
    return false
  }
  if (parsed.host === '' || USER_INFO.test(value) || parsed.hash !== '' || parsed.pathname.split('/').some(looksLikeCredential)) return false
  return ![...parsed.searchParams].some(([name, item]) => looksLikeCredential(name) || (item !== '' && (isSensitiveName(name) || looksLikeCredential(item))))
}

const holdsNothingSecret = (value) => {
  const trimmed = value.trim()
  return trimmed === '' || isOnlyReferences(trimmed) || (!/\s/u.test(trimmed) && isFullAddress(trimmed))
}

const isPlainValue = (value) => {
  const trimmed = value.trim()
  return holdsNothingSecret(trimmed) || (!/\s/u.test(trimmed) && isHostName(trimmed))
}

const endsAmbiguous = (word) => AMBIGUOUS_WORDS.some((ending) => word.endsWith(ending))

const endsLikeCredential = (name) => {
  const words = nameWords(name).filter((word) => /\p{L}/u.test(word))
  const last = words.at(-1)
  if (last === undefined) return false
  return endsAmbiguous(last)
    || (CREDENTIAL_NOUNS.includes(last) && words.some(endsAmbiguous))
    || CREDENTIAL_NOUNS.some((noun) => last.endsWith(noun) && endsAmbiguous(last.slice(0, -noun.length)))
}

const hasScheme = (value) => {
  const fields = wordsOf(value)
  return fields.length > 1 && isCredentialScheme(fields[0])
}

const isCredentialValue = (value) => hasScheme(value)
  || wordsOf(value).some(hasTokenPrefix)
  || (!isPlainValue(value) && (value.includes(SCHEME_SEPARATOR) || looksLikeCredential(value)))

export const isSecretVariable = (name, value) => {
  if (isFirmName(name) || (isSensitiveName(name) && endsLikeCredential(name))) return !holdsNothingSecret(value)
  return isSensitiveName(name) && isCredentialValue(value)
}

export function isPlaceholder(value) {
  const trimmed = value.trim()
  const names = placeholderNames(trimmed)
  if (names.length === 0 || !names.every((name) => fallbackText(name) === '')) return false
  const lead = trimmed.slice(0, trimmed.indexOf(PLACEHOLDER_OPEN))
  const scheme = lead.trimEnd()
  return fillPlaceholders(trimmed, () => '').slice(lead.length).trim() === '' && (lead === '' || (scheme !== lead && isCredentialScheme(scheme)))
}

function markedSecret(entry) {
  if (entry === null) return false
  if (!isPlainObject(entry)) return undefined
  let marked = false
  for (const [field, flag] of Object.entries(entry)) {
    if (field.toLowerCase() !== MARK_FIELD || flag === null) continue
    if (typeof flag !== 'boolean') return undefined
    marked = flag
  }
  return marked
}

export function secretMarks(text) {
  if (typeof text !== 'string' || text.trim() === '') return NO_MARKS
  let marks
  try {
    marks = JSON.parse(text)
  } catch {
    return UNREADABLE_MARKS
  }
  if (marks === null) return NO_MARKS
  if (!isPlainObject(marks)) return UNREADABLE_MARKS
  const names = new Set()
  for (const [name, entry] of Object.entries(marks)) {
    const marked = markedSecret(entry)
    if (marked === undefined) return UNREADABLE_MARKS
    if (marked) names.add(name)
  }
  return { names, unreadable: false }
}

const isMarkedValue = (value) => value !== null && (typeof value !== 'string' || (value !== '' && !isPlaceholder(value)))

const isNamedValue = (name, value) => typeof value === 'string' && value !== '' && isSecretVariable(name, value)

export function withoutSecretValues(values, marks = '') {
  const { names, unreadable } = secretMarks(marks)
  const blanked = []
  const kept = exactEntries(values).map(([name, value]) => {
    if (!(unreadable || names.has(name) ? isMarkedValue(value) : isNamedValue(name, value))) return [name, value]
    blanked.push(name)
    return [name, '']
  })
  return { values: exactObject(kept), blanked: blanked.sort(byCodePoint) }
}
