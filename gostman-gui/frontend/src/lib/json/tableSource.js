import { withoutBom } from './bom'
import { parseExact } from './exactJson'
import { tableEngine } from './jsonTable'
import { readTable, readTableCell, readTableCsv, readTableLists, readTableOrder } from './jsonTasks'

export const directSource = (text) => {
  try {
    const json = withoutBom(text)
    const engine = tableEngine(JSON.parse(json), () => parseExact(json))
    return {
      lists: engine.lists(),
      open: async (index) => engine.open(index),
      order: async (index, sort, query) => engine.order(index, sort, query),
      cell: async (index, row, column) => engine.cell(index, row, column),
      csv: async (index, sort, query) => engine.csv(index, sort, query),
    }
  } catch {
    return null
  }
}

export const workerSource = (text) => ({
  lists: null,
  readLists: () => readTableLists(text),
  open: (index) => readTable(text, index),
  order: (index, sort, query) => readTableOrder(text, index, sort, query),
  cell: (index, row, column) => readTableCell(text, index, row, column),
  csv: (index, sort, query) => readTableCsv(text, index, sort, query),
})
