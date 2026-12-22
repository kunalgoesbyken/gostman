import { isJsonNumber } from '../json/exactJson'

export const CSV_MEDIA_TYPE = 'text/csv'

const LINE_BREAK = '\r\n'
const SEPARATOR = ','
const QUOTE = '"'
const CELL_SEPARATOR = '\t'
const SPECIAL_CHARACTERS = [SEPARATOR, QUOTE, CELL_SEPARATOR, '\r', '\n']
const CELL_BREAKS = /[\t\r\n\v\f\u0085\u2028\u2029]+/gu
const FORMULA_STARTS = ['=', '+', '-', '@', '\t', '\r']
const FORMULA_GUARD = "'"

const guarded = (value) => (typeof value === 'string' && FORMULA_STARTS.some((start) => value.startsWith(start)) && !isJsonNumber(value) ? FORMULA_GUARD + value : value)

const quoted = (text) => `${QUOTE}${text.replaceAll(QUOTE, QUOTE + QUOTE)}${QUOTE}`

function field(value) {
  const text = String(guarded(value) ?? '')
  return SPECIAL_CHARACTERS.some((character) => text.includes(character)) ? quoted(text) : text
}

function cell(value) {
  const text = String(value ?? '').replace(CELL_BREAKS, ' ').trim()
  return text.startsWith(QUOTE) ? quoted(text) : guarded(text)
}

export const csvLine = (values) => values.map(field).join(SEPARATOR)

export const sheetLine = (values) => values.map(cell).join(CELL_SEPARATOR)

export const csvDocument = (lines) => lines.join(LINE_BREAK) + LINE_BREAK
