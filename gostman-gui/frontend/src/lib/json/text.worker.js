import { breakRows } from '../response/largeText'
import { findMatches } from '../response/textSearch'

let loaded = ''

const TASKS = {
  load: ({ text }) => {
    loaded = text
    return { transfer: [] }
  },
  find: ({ query }) => {
    const matches = Uint32Array.from(findMatches(loaded, query))
    return { matches, transfer: [matches.buffer] }
  },
  rows: ({ columns }) => {
    const rows = breakRows(loaded, columns)
    const starts = Uint32Array.from(rows.starts)
    const ends = Uint32Array.from(rows.ends)
    return { starts, ends, transfer: [starts.buffer, ends.buffer] }
  },
}

self.onmessage = ({ data }) => {
  if (!Object.hasOwn(TASKS, data.task)) return
  try {
    const { transfer, ...result } = TASKS[data.task](data)
    self.postMessage({ id: data.id, ...result }, transfer)
  } catch (error) {
    self.postMessage({ id: data.id, failure: error.message })
  }
}
