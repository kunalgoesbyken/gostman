import JsonWorker from './json.worker.js?worker'
import { createWorkerClient } from './workerClient'
import { filterAllowance } from '../scripting/limits'

const client = createWorkerClient(JsonWorker)

export const formatJsonText = (text) => client.run('format', { text }).then((result) => result.text)

export function filterJsonText(text, path, withValue) {
  const allowance = filterAllowance()
  const deadline = {
    limit: allowance.limit,
    get outcome() {
      return { active: true, error: allowance.message }
    },
  }
  return client.run('filter', { text, path, withValue }, deadline)
}

export const readTableLists = (text) => client.run('tableLists', { text }).then((result) => result.lists)

export const readTable = (text, index) => client.run('tableOpen', { text, index }).then((result) => result.table)

export const readTableOrder = (text, index, sort, query) => client.run('tableOrder', { text, index, sort, query }).then((result) => result.order)

export const readTableCell = (text, index, row, column) => client.run('tableCell', { text, index, row, column }).then((result) => result.cell)

export const readTableSheet = (text, index, sort, query) => client.run('tableSheet', { text, index, sort, query }).then((result) => result.sheet)
