import { DAY_MS, HOUR_MS, MINUTE_MS, SECOND_MS, WEEK_MS } from '../time'

const DEFAULT_PATTERN = 'YYYY-MM-DDTHH:mm:ss.SSS[Z]'

export const UNIT_MILLISECONDS = {
  millisecond: 1,
  second: SECOND_MS,
  minute: MINUTE_MS,
  hour: HOUR_MS,
  day: DAY_MS,
  week: WEEK_MS,
}

export const pad = (value, width = 2) => String(value).padStart(width, '0')

const TOKENS = [
  ['YYYY', (date) => pad(date.getUTCFullYear(), 4)],
  ['SSS', (date) => pad(date.getUTCMilliseconds(), 3)],
  ['MM', (date) => pad(date.getUTCMonth() + 1, 2)],
  ['DD', (date) => pad(date.getUTCDate(), 2)],
  ['HH', (date) => pad(date.getUTCHours(), 2)],
  ['mm', (date) => pad(date.getUTCMinutes(), 2)],
  ['ss', (date) => pad(date.getUTCSeconds(), 2)],
]

function toDate(value) {
  const date = value === undefined ? new Date() : new Date(value)
  if (Number.isNaN(date.getTime())) throw new Error(`"${value}" is not a valid date.`)
  return date
}

export function formatWith(tokens, date, pattern) {
  let output = ''
  let index = 0
  while (index < pattern.length) {
    if (pattern[index] === '[') {
      const end = pattern.indexOf(']', index)
      const literalEnd = end < 0 ? pattern.length : end
      output += pattern.slice(index + 1, literalEnd)
      index = literalEnd + 1
      continue
    }
    const token = tokens.find(([name]) => pattern.startsWith(name, index))
    output += token ? token[1](date) : pattern[index]
    index += token ? token[0].length : 1
  }
  return output
}

const format = (value, pattern = DEFAULT_PATTERN) => formatWith(TOKENS, toDate(value), pattern)

function add(value, amount, unit = 'millisecond') {
  const name = String(unit)
  const size = UNIT_MILLISECONDS[name.endsWith('s') ? name.slice(0, -1) : name]
  if (!size) throw new Error(`Unknown time unit "${unit}". Use ${Object.keys(UNIT_MILLISECONDS).join(', ')}.`)
  return new Date(toDate(value).getTime() + amount * size).toISOString()
}

export const createDates = () => ({
  now: () => new Date().toISOString(),
  timestamp: (value) => toDate(value).getTime(),
  unix: (value) => Math.floor(toDate(value).getTime() / SECOND_MS),
  format,
  add,
})
