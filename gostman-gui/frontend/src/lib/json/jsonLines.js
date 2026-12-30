import { withoutBom } from './bom'

const RECORD_SEPARATOR = '\u001e'
const LINE_BREAK = '\n'
const OBJECT_START = '{'
const MIN_DETECTED_LINES = 2
const LINES_SUBTYPES = ['ndjson', 'x-ndjson', 'jsonl', 'x-jsonl', 'jsonlines', 'x-jsonlines', 'json-seq', 'stream+json']

export function isLinesType(contentType) {
  const subtype = contentType.split('/')[1] ?? ''
  return LINES_SUBTYPES.some((name) => subtype === name || subtype.endsWith(`+${name}`))
}

function* recordsOf(text) {
  const body = withoutBom(text)
  const separator = body.includes(RECORD_SEPARATOR) ? RECORD_SEPARATOR : LINE_BREAK
  let start = 0
  let number = 0
  while (start <= body.length) {
    const end = body.indexOf(separator, start)
    const stop = end === -1 ? body.length : end
    number += 1
    const value = body.slice(start, stop).trim()
    if (value !== '') yield { value, number }
    start = stop + 1
  }
}

function parses(value) {
  try {
    JSON.parse(value)
    return true
  } catch {
    return false
  }
}

const isObjectLine = (value) => value.startsWith(OBJECT_START) && parses(value)

export function looksLikeLines(text) {
  let previous = null
  let count = 0
  for (const { value } of recordsOf(text)) {
    if (previous !== null && !isObjectLine(previous)) return false
    previous = value
    count += 1
  }
  return count >= MIN_DETECTED_LINES && previous.startsWith(OBJECT_START)
}

export function readLines(text) {
  const values = []
  const skipped = []
  for (const { value, number } of recordsOf(text)) {
    if (parses(value)) values.push(value)
    else skipped.push(number)
  }
  return { text: `[${values.join(',')}]`, count: values.length, skipped }
}
