import { statusClassOf, timeOf } from './callHistory'
import { csvDocument, csvLine } from './csv'

export const CALLS_FILE_NAME = 'gostman-calls.csv'

const MINUTE_MS = 60 * 1000
const MINUTES_PER_HOUR = 60

const pad = (number) => String(number).padStart(2, '0')

function isoWithOffset(time) {
  const offset = -new Date(time).getTimezoneOffset()
  const local = new Date(time + offset * MINUTE_MS).toISOString().slice(0, -1)
  const distance = Math.abs(offset)
  return `${local}${offset < 0 ? '-' : '+'}${pad(Math.floor(distance / MINUTES_PER_HOUR))}:${pad(distance % MINUTES_PER_HOUR)}`
}

const statusOf = (call) => (call.statusCode > 0 ? call.statusCode : statusClassOf(call))

export function callsCsv(rows, headers, urlOf) {
  const lines = rows.map(({ entry, call }) => csvLine([isoWithOffset(timeOf(call)), entry.method, urlOf(entry), statusOf(call), call.reason, call.durationMs, call.size]))
  return csvDocument([csvLine(headers), ...lines])
}
