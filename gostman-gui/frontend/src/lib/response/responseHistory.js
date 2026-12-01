import { lookup } from '../dataUtils'
import { formatBytes } from '../byteSize'
import { compareText, formatTime as formatMoment } from '../i18n/format'
import { durationText, shortMomentText, sizeText, statusText } from './callDisplay'
import { ERROR_TITLES, textBody } from './response'
import { RESPONSE_TEXT } from './responseText'

const RESPONSE_HISTORY_LIMIT = 10
const MAX_KEPT_BODY = 2 * 1024 * 1024
const TIME_OPTIONS = { hour: '2-digit', minute: '2-digit', second: '2-digit' }

export function rememberResponse(history = [], response, at) {
  if (!response || (response.body || '').length > MAX_KEPT_BODY) return history
  return [{ at, response }, ...history].slice(0, RESPONSE_HISTORY_LIMIT)
}

const isToday = (at) => new Date(at).toDateString() === new Date().toDateString()

export const formatTime = (at) => (isToday(at) ? formatMoment(at, TIME_OPTIONS) : shortMomentText(at))

export function sourceText(source) {
  const text = RESPONSE_TEXT.history
  if (source?.kind === 'cli') return source.name ? text.sourceCli({ command: source.name }) : text.sourceCliUnnamed
  if (source?.kind === 'mcp') return source.name ? text.sourceMcp({ name: source.name }) : text.sourceMcpUnnamed
  return ''
}

export function describeResponse({ at, response, source }) {
  const outcome = response.error ? lookup(ERROR_TITLES, response.error) || response.error : response.status
  const details = response.error ? [] : [RESPONSE_TEXT.milliseconds(response.durationMs), formatBytes(response.size)]
  return [formatTime(at), outcome, ...details, sourceText(source)].filter(Boolean).join(' · ')
}

export const describeKept = ({ at, call }) => (
  [formatTime(at), statusText(call), durationText(call.durationMs), sizeText(call.size), sourceText(call.source)].filter(Boolean).join(' · ')
)

const LANGUAGE_JSON = 'json'
const LANGUAGE_TEXT = 'plaintext'

function prettyJson(response) {
  try {
    return JSON.stringify(JSON.parse(textBody(response)), null, 2)
  } catch {
    return null
  }
}

const prettyText = (response) => prettyJson(response) ?? textBody(response)

const headerText = (response) => (response.headers || [])
  .map(({ key, value }) => `${key}: ${value}`)
  .sort(compareText)
  .join('\n')

export const COMPARE_PARTS = {
  body: { get label() { return RESPONSE_TEXT.history.bodyPart }, text: prettyText, language: (response) => (prettyJson(response) === null ? LANGUAGE_TEXT : LANGUAGE_JSON) },
  headers: { get label() { return RESPONSE_TEXT.history.headersPart }, text: headerText, language: () => LANGUAGE_TEXT },
}
