import RUN_LIMITS from '../../../../../runner/limits.json'
import { isPlainObject } from '../dataUtils.js'
import { RUN_DATA_TEXT } from './runDataText'
import { readWorkbookRows, WorkbookError } from '../data/xlsx.js'

const BYTE_ORDER_MARK = '﻿'
const QUOTE = '"'
const JSON_EXTENSION = /\.json$/i
const WORKBOOK_EXTENSION = /\.xlsx$/i

export const MAX_ITERATIONS = RUN_LIMITS.maxIterations

export const DATA_ACCEPT = '.csv,.json,.xlsx,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export const DATA_FILE_ERROR = {
  get tooManyRows() {
    return RUN_DATA_TEXT.tooManyRows(MAX_ITERATIONS)
  },
  get empty() {
    return RUN_DATA_TEXT.empty
  },
  get notArray() {
    return RUN_DATA_TEXT.notArray
  },
  get unreadable() {
    return RUN_DATA_TEXT.unreadable
  },
}

function splitRecords(text) {
  const records = []
  let record = []
  let field = ''
  let quoted = false
  const endField = () => {
    record.push(field)
    field = ''
  }
  const endRecord = () => {
    endField()
    records.push(record)
    record = []
  }
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]
    if (quoted) {
      if (character !== QUOTE) field += character
      else if (text[index + 1] === QUOTE) {
        field += QUOTE
        index += 1
      } else quoted = false
    } else if (character === QUOTE) quoted = true
    else if (character === ',') endField()
    else if (character === '\n') endRecord()
    else if (character !== '\r') field += character
  }
  if (field !== '' || record.length > 0) endRecord()
  return records.filter((candidate) => candidate.length > 1 || candidate[0].trim() !== '')
}

function parseCsv(text) {
  const [header = [], ...records] = splitRecords(text)
  const names = header.map((name) => name.trim())
  return records.map((record) => Object.fromEntries(
    names.flatMap((name, index) => (name ? [[name, record[index] ?? '']] : [])),
  ))
}

function parseJsonRows(text) {
  const parsed = JSON.parse(text)
  if (!Array.isArray(parsed) || !parsed.every(isPlainObject)) throw new Error(DATA_FILE_ERROR.notArray)
  return parsed
}

function checkedRows(rows) {
  if (rows.length === 0) throw new Error(DATA_FILE_ERROR.empty)
  if (rows.length > MAX_ITERATIONS) throw new Error(DATA_FILE_ERROR.tooManyRows)
  return rows
}

function parseDataFile(name, content) {
  const text = content.startsWith(BYTE_ORDER_MARK) ? content.slice(1) : content
  return checkedRows(JSON_EXTENSION.test(name) ? parseJsonRows(text) : parseCsv(text))
}

export async function readDataFile(file) {
  if (!WORKBOOK_EXTENSION.test(file.name)) return parseDataFile(file.name, await file.text())
  try {
    return checkedRows(await readWorkbookRows(await file.arrayBuffer()))
  } catch (error) {
    if (error instanceof WorkbookError) throw new Error(DATA_FILE_ERROR.unreadable)
    throw error
  }
}

export const iterationCount = (rows, iterations) => {
  const requested = Math.min(MAX_ITERATIONS, Math.max(0, Math.trunc(iterations) || 0))
  if (rows.length === 0) return Math.max(requested, 1)
  return requested > 0 ? Math.min(requested, rows.length) : rows.length
}

export const dataColumns = (rows) => [...new Set(rows.flatMap(Object.keys))]

export const iterationVariables = (rows, iteration, count) => ({
  ...(rows[iteration] || {}),
  iteration: iteration + 1,
  iterationCount: count,
})

export function withdrawnValues(before, given, current) {
  const restored = {}
  const forgotten = []
  for (const [name, value] of Object.entries(given)) {
    if (current[name] !== value) continue
    if (Object.hasOwn(before, name)) restored[name] = before[name]
    else forgotten.push(name)
  }
  return { restored, forgotten }
}
