import { callsOf, compactCall, timeOf, withoutKeptResponse } from './callHistory'
import { MEGABYTE } from '../byteUnits'

export const HISTORY_BYTES = 3 * MEGABYTE
export const KEPT_BODY_BYTES = 128 * MEGABYTE
const FULL_SHARE = 0.9

const sizes = new WeakMap()
const keptSizes = new WeakMap()

function cached(cache, entry, measure) {
  if (!cache.has(entry)) cache.set(entry, measure(entry))
  return cache.get(entry)
}

export const entryBytes = (entry) => cached(sizes, entry, (value) => JSON.stringify(value).length)

export const historyBytes = (entries) => entries.reduce((total, entry) => total + entryBytes(entry), 0)

const keptBytesOf = (entry) => cached(keptSizes, entry, (value) => callsOf(value).reduce((total, call) => total + (call.responseId ? call.size ?? 0 : 0), 0))

export function withinKeptBytes(history, budget) {
  let excess = history.reduce((total, entry) => total + keptBytesOf(entry), 0) - budget
  if (excess <= 0) return history
  const oldestFirst = history.flatMap(callsOf).filter((call) => call.responseId).sort((first, second) => timeOf(first) - timeOf(second))
  const dropped = new Set()
  for (const call of oldestFirst) {
    if (excess <= 0) break
    dropped.add(call.responseId)
    excess -= call.size ?? 0
  }
  return history.map((entry) => (callsOf(entry).some((call) => dropped.has(call.responseId))
    ? { ...entry, calls: callsOf(entry).map((call) => compactCall(dropped.has(call.responseId) ? withoutKeptResponse(call) : call)) }
    : entry))
}

export const FULL_BY_COUNT = 'count'
export const FULL_BY_SIZE = 'size'

export function fullnessOf(entries, limit, size) {
  if (entries.length >= limit) return FULL_BY_COUNT
  return size >= HISTORY_BYTES * FULL_SHARE ? FULL_BY_SIZE : ''
}
