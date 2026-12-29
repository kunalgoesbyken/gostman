import { REASONS, REASON_NAMES, REASON_UNKNOWN, noResponseReason } from './noResponse'
import { FAMILY_CLIENT_ERROR, FAMILY_REDIRECT, FAMILY_SERVER_ERROR, FAMILY_SUCCESS, statusFamily } from '../request/httpStatus'
import { MINUTE_MS } from '../time'
import { HOST_LIMIT, QUERY_LIMIT } from './sentUrl'

export const CLASS_SUCCESS = FAMILY_SUCCESS
export const CLASS_REDIRECT = FAMILY_REDIRECT
export const CLASS_CLIENT_ERROR = FAMILY_CLIENT_ERROR
export const CLASS_SERVER_ERROR = FAMILY_SERVER_ERROR
export const CLASS_OTHER = 'other'
export const CLASS_NONE = 'none'
export const STATUS_CLASSES = [CLASS_SUCCESS, CLASS_REDIRECT, CLASS_CLIENT_ERROR, CLASS_SERVER_ERROR, CLASS_OTHER, CLASS_NONE]

const isMeasure = (value) => Number.isFinite(value) && value >= 0
const measureOf = (value) => (isMeasure(value) ? Math.round(value) : null)
const statusOf = (value) => (Number.isSafeInteger(value) && value > 0 ? value : 0)
const isTime = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value))
const reasonOf = (raw) => {
  if (raw.noResponse !== true) return ''
  return REASONS.includes(raw.reason) ? raw.reason : REASON_UNKNOWN
}

export const SOURCE_APP = 'app'
export const SOURCE_KINDS = [SOURCE_APP, 'cli', 'mcp']
const RESPONSE_ID = /^[0-9]{8}T[0-9]{9}Z-[0-9a-z]{8}(-[0-9a-f]{8})?$/
const SOURCE_NAME_LIMIT = 80

const textOf = (value, limit) => (typeof value === 'string' ? value.slice(0, limit) : '')

const responseIdOf = (value) => (typeof value === 'string' && RESPONSE_ID.test(value) ? value : '')

function sourceOf(value) {
  if (!value || !SOURCE_KINDS.includes(value.kind) || value.kind === SOURCE_APP) return null
  const name = typeof value.name === 'string' ? value.name.trim().slice(0, SOURCE_NAME_LIMIT) : ''
  return name ? { kind: value.kind, name } : { kind: value.kind }
}

export function normalizeCall(raw) {
  if (!raw || !isTime(raw.at)) return null
  return {
    at: raw.at,
    statusCode: statusOf(raw.statusCode),
    noResponse: raw.noResponse === true,
    reason: reasonOf(raw),
    durationMs: measureOf(raw.durationMs),
    size: measureOf(raw.size),
    responseId: responseIdOf(raw.responseId),
    source: sourceOf(raw.source),
    host: textOf(raw.host, HOST_LIMIT),
    query: textOf(raw.query, QUERY_LIMIT),
  }
}

export function callsOf(entry) {
  const calls = Array.isArray(entry?.calls) ? entry.calls.map(normalizeCall).filter(Boolean) : []
  if (calls.length > 0 || !isTime(entry?.timestamp)) return calls
  return [normalizeCall({ at: entry.timestamp, statusCode: entry.statusCode, noResponse: entry.noResponse })]
}

export function callFromResponse(response, statusCode, noResponse, at, kept = {}) {
  return normalizeCall({ at, statusCode, noResponse, reason: noResponse ? noResponseReason(response) : '', durationMs: response?.durationMs, size: noResponse ? null : response?.size, ...kept })
}

export const withoutKeptResponse = (call) => ({ ...call, responseId: '' })

export function keptWithin(calls, count = Infinity) {
  let kept = 0
  return calls.map((call) => {
    if (!call.responseId) return call
    kept += 1
    return kept <= count ? call : withoutKeptResponse(call)
  })
}

export const keptResponseIds = (entries) => entries.flatMap((entry) => callsOf(entry).map((call) => call.responseId).filter(Boolean))

export const totalCallsOf = (entries) => entries.reduce((total, entry) => total + entry.calls.length, 0)

export const newestFirst = (calls) => [...calls].sort((first, second) => timeOf(second) - timeOf(first))

export const recordCall = (calls, call, limit) => newestFirst([call, ...calls]).slice(0, Math.max(1, limit))

export function compactCall({ at, statusCode, noResponse, reason, durationMs, size, responseId, source, host, query }) {
  return {
    at,
    ...(statusCode > 0 && { statusCode }),
    ...(noResponse && { noResponse }),
    ...(REASONS.includes(reason) && { reason }),
    ...(durationMs !== null && { durationMs }),
    ...(size !== null && { size }),
    ...(responseId && { responseId }),
    ...(source && { source }),
    ...(host && { host }),
    ...(query && { query }),
  }
}

export function statusClassOf(call) {
  if (call.noResponse) return CLASS_NONE
  return statusFamily(call.statusCode) ?? CLASS_OTHER
}

export const timeOf = (call) => Date.parse(call.at)

export const outcomeKeyOf = (raw) => (raw.noResponse === true ? -statusOf(raw.statusCode) - 1 : statusOf(raw.statusCode))

export function filterCalls(calls, { classes, reasons = null, minMs = null, maxMs = null, from = null, to = null }) {
  return calls.filter((call) => {
    const time = timeOf(call)
    if (from !== null && time < from) return false
    if (to !== null && time > to) return false
    if (!classes.has(statusClassOf(call))) return false
    if (reasons && call.noResponse && !reasons.has(call.reason)) return false
    if (minMs === null && maxMs === null) return true
    if (call.durationMs === null) return false
    return (minMs === null || call.durationMs >= minMs) && (maxMs === null || call.durationMs <= maxMs)
  })
}

function percentile(sorted, fraction) {
  if (sorted.length === 0) return null
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(fraction * sorted.length) - 1))
  return sorted[index]
}

const OK_CLASSES = [CLASS_SUCCESS, CLASS_REDIRECT]
const FAILED_CLASSES = [CLASS_CLIENT_ERROR, CLASS_SERVER_ERROR, CLASS_NONE]

const countIn = (calls, names) => calls.filter((call) => names.includes(statusClassOf(call))).length

export function summarizeCalls(calls) {
  const durations = calls.map((call) => call.durationMs).filter((value) => value !== null).sort((first, second) => first - second)
  const sizes = calls.map((call) => call.size).filter((value) => value !== null)
  const okCount = countIn(calls, OK_CLASSES)
  return {
    count: calls.length,
    okCount,
    failedCount: countIn(calls, FAILED_CLASSES),
    successRate: calls.length === 0 ? null : okCount / calls.length,
    p50Ms: percentile(durations, 0.5),
    p95Ms: percentile(durations, 0.95),
    maxMs: durations.at(-1) ?? null,
    averageSize: sizes.length === 0 ? null : Math.round(sizes.reduce((sum, size) => sum + size, 0) / sizes.length),
  }
}

export function countByClass(calls) {
  const counts = Object.fromEntries(STATUS_CLASSES.map((name) => [name, 0]))
  for (const call of calls) counts[statusClassOf(call)] += 1
  return counts
}

export function countByReason(calls) {
  const counts = Object.fromEntries(REASON_NAMES.map((name) => [name, 0]))
  for (const call of calls) if (call.noResponse) counts[call.reason] += 1
  return counts
}

export function timeSpan(calls) {
  if (calls.length === 0) return null
  const times = calls.map(timeOf)
  return { from: Math.min(...times), to: Math.max(...times) }
}

export function paddedSpan(span, minimumMs = MINUTE_MS) {
  const width = span.to - span.from
  if (width >= minimumMs) return { from: span.from - width * 0.02, to: span.to + width * 0.02 }
  const middle = (span.from + span.to) / 2
  return { from: middle - minimumMs / 2, to: middle + minimumMs / 2 }
}
