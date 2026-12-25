import { installFromMessage } from '../i18n/core'
import { withoutBom } from './bom'
import { filterJson } from '../response/responseSearch'
import { parseExact, plainValue, prettyJson } from './exactJson'
import { tableEngine } from './jsonTable'

let parsedText = null
let parsedValue
let engineText = null
let engine

function parse(text) {
  if (text !== parsedText) {
    parsedValue = JSON.parse(withoutBom(text))
    parsedText = text
  }
  return parsedValue
}

function tables(text) {
  if (text !== engineText) {
    engine = tableEngine(parse(text), () => parseExact(withoutBom(text)))
    engineText = text
  }
  return engine
}

const TASKS = {
  format: ({ text }) => ({ text: prettyJson(text) }),
  filter: ({ text, path, withValue }) => {
    const { value, ...result } = filterJson(parse(text), path, () => parseExact(withoutBom(text)))
    return withValue ? { ...result, value: plainValue(value) } : result
  },
  tableLists: ({ text }) => ({ lists: tables(text).lists() }),
  tableOpen: ({ text, index }) => ({ table: tables(text).open(index) }),
  tableOrder: ({ text, index, sort, query }) => ({ order: tables(text).order(index, sort, query) }),
  tableCell: ({ text, index, row, column }) => ({ cell: tables(text).cell(index, row, column) }),
  tableSheet: ({ text, index, sort, query }) => ({ sheet: tables(text).sheet(index, sort, query) }),
}

self.onmessage = ({ data }) => {
  if (installFromMessage(data)) return
  try {
    self.postMessage({ id: data.id, ...TASKS[data.task](data) })
  } catch (error) {
    self.postMessage({ id: data.id, failure: error.message })
  }
}
