import { isJsonNumber } from '../json/exactJson'

export const CSV_MEDIA_TYPE = 'text/csv'

const LINE_BREAK = '\r\n'
const SEPARATOR = ','
const QUOTE = '"'
const SPECIAL_CHARACTERS = [SEPARATOR, QUOTE, '\r', '\n']
const FORMULA_STARTS = ['=', '+', '-', '@', '\t', '\r']
const FORMULA_GUARD = "'"

const guarded = (value) => (typeof value === 'string' && FORMULA_STARTS.some((start) => value.startsWith(start)) && !isJsonNumber(value) ? FORMULA_GUARD + value : value)

function field(value) {
  const text = String(guarded(value) ?? '')
  return SPECIAL_CHARACTERS.some((character) => text.includes(character)) ? `${QUOTE}${text.replaceAll(QUOTE, QUOTE + QUOTE)}${QUOTE}` : text
}

export const csvLine = (values) => values.map(field).join(SEPARATOR)

export const csvDocument = (lines) => lines.join(LINE_BREAK) + LINE_BREAK
