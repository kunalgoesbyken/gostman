import { lookup } from '../dataUtils'
import { formatBytes } from '../byteSize'
import { MEGABYTE } from '../byteUnits'
import { compareText, formatTime as formatMoment } from '../i18n/format'
import { prettyJson as formatJson } from '../json/exactJson'
import { shortMomentText } from './callDisplay'
import { ERROR_TITLES, textBody } from './response'
import { RESPONSE_TEXT } from './responseText'
import { requestText, sentViewOf } from './sentView'

const RESPONSE_HISTORY_LIMIT = 10
const MAX_KEPT_BODY = 2 * MEGABYTE

export function rememberResponse(history = [], response, at, request = null) {
  if (!response || (response.body || '').length > MAX_KEPT_BODY) return history
  return [{ at, response, request }, ...history].slice(0, RESPONSE_HISTORY_LIMIT)
}

const isToday = (at) => new Date(at).toDateString() === new Date().toDateString()

export const formatTime = (at) => (isToday(at) ? formatMoment(at) : shortMomentText(at))

export function sourceText(source) {
  const text = RESPONSE_TEXT.history
  if (source?.kind === 'cli') return source.name ? text.sourceCli({ command: source.name }) : text.sourceCliUnnamed
  if (source?.kind === 'mcp') return source.name ? text.sourceMcp({ name: source.name }) : text.sourceMcpUnnamed
  return ''
}

export function describeResponse({ at, response, source }) {
  const outcome = response.error ? lookup(ERROR_TITLES, response.error) || response.error : response.status
  const details = response.error ? [] : [RESPONSE_TEXT.milliseconds(response.durationMs), formatBytes(response.size)]
  const cutOff = response.incomplete ? RESPONSE_TEXT.history.incomplete : ''
  return [formatTime(at), outcome, ...details, cutOff, sourceText(source)].filter(Boolean).join(' · ')
}

const LANGUAGE_JSON = 'json'
const LANGUAGE_TEXT = 'plaintext'

function prettyJson(response) {
  try {
    return formatJson(textBody(response))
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
  body: { get label() { return RESPONSE_TEXT.history.bodyPart }, text: ({ response }) => prettyText(response), language: ({ response }) => (prettyJson(response) === null ? LANGUAGE_TEXT : LANGUAGE_JSON) },
  headers: { get label() { return RESPONSE_TEXT.history.headersPart }, text: ({ response }) => headerText(response), language: () => LANGUAGE_TEXT },
  request: { get label() { return RESPONSE_TEXT.history.requestPart }, text: ({ response, request }) => requestText(sentViewOf(response, request)), language: () => LANGUAGE_TEXT },
}
