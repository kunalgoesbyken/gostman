import { isExactNumber, keysInOrder, stringifyExact } from './exactJson'
import { csvDocument, sheetLine } from '../response/csv'
import { naturalCompare } from '../i18n/format'

export const MAX_TABLE_COLUMNS = 100
export const MAX_TABLE_CELLS = 3_000_000
export const MAX_TABLE_LISTS = 50
export const CELL_CLIP_CHARS = 200
export const CELL_CLIPPED = 8
export const CELL_KIND_MASK = 7
export const CELL = { MISSING: 0, NULL: 1, STRING: 2, NUMBER: 3, BOOLEAN: 4, NESTED: 5 }
export const SORT_ASCENDING = 'asc'
export const SORT_DESCENDING = 'desc'

const MAX_LIST_DEPTH = 6
const MAX_LIST_VISITS = 100_000
const ELLIPSIS = '…'
const INTEGER = /^-?\d+$/u
const CELL_SEPARATOR = '\u0000'

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value) && !isExactNumber(value)

const isHighSurrogate = (code) => code >= 0xd800 && code <= 0xdbff

function kindOf(value) {
  if (value === undefined) return CELL.MISSING
  if (value === null) return CELL.NULL
  if (typeof value === 'string') return CELL.STRING
  if (typeof value === 'boolean') return CELL.BOOLEAN
  return isExactNumber(value) ? CELL.NUMBER : CELL.NESTED
}

function fullText(kind, value) {
  if (kind === CELL.MISSING) return ''
  if (kind === CELL.NULL) return 'null'
  if (kind === CELL.STRING) return value
  if (kind === CELL.BOOLEAN) return String(value)
  return stringifyExact(value)
}

function clipped(text) {
  if (text.length <= CELL_CLIP_CHARS) return text
  const end = isHighSurrogate(text.charCodeAt(CELL_CLIP_CHARS - 1)) ? CELL_CLIP_CHARS - 1 : CELL_CLIP_CHARS
  return text.slice(0, end) + ELLIPSIS
}

const valueAt = (root, path) => path.reduce((value, key) => value[key], root)

const cellValue = (row, key) => (Object.hasOwn(row, key) ? row[key] : undefined)

function findLists(root) {
  const lists = []
  const queue = [{ value: root, path: [], depth: 0 }]
  let visits = 0
  for (let at = 0; at < queue.length && visits < MAX_LIST_VISITS; at += 1) {
    const { value, path, depth } = queue[at]
    visits += 1
    if (Array.isArray(value)) {
      const count = value.filter(isRecord).length
      if (count > 0) lists.push({ path, depth, count, length: value.length })
    } else if (isRecord(value) && depth < MAX_LIST_DEPTH) {
      for (const key of keysInOrder(value)) queue.push({ value: value[key], path: [...path, key], depth: depth + 1 })
    }
  }
  return lists.sort((first, second) => first.depth - second.depth || second.count - first.count).slice(0, MAX_TABLE_LISTS)
}

function openTable(root, list) {
  const items = valueAt(root, list.path)
  const rows = items.filter(isRecord)
  const everyKey = new Set()
  for (const row of rows) for (const key of keysInOrder(row)) everyKey.add(key)
  const limit = Math.max(1, Math.min(MAX_TABLE_COLUMNS, Math.floor(MAX_TABLE_CELLS / rows.length)))
  const columns = [...everyKey].slice(0, limit)
  const texts = new Array(rows.length * columns.length)
  const kinds = new Uint8Array(rows.length * columns.length)
  rows.forEach((row, rowIndex) => {
    columns.forEach((key, columnIndex) => {
      const value = cellValue(row, key)
      const kind = kindOf(value)
      const text = kind === CELL.MISSING ? '' : fullText(kind, value)
      const at = rowIndex * columns.length + columnIndex
      texts[at] = kind === CELL.NUMBER ? text : clipped(text)
      kinds[at] = kind | (kind !== CELL.NUMBER && text.length > CELL_CLIP_CHARS ? CELL_CLIPPED : 0)
    })
  })
  return { rows, columns, haystack: null, view: { columns, totalColumns: everyKey.size, count: rows.length, skipped: items.length - rows.length, texts, kinds } }
}

function compareNumbers(first, second) {
  const left = Number(first)
  const right = Number(second)
  if (left !== right) return left < right ? -1 : 1
  if (!INTEGER.test(first) || !INTEGER.test(second)) return 0
  const exactLeft = BigInt(first)
  const exactRight = BigInt(second)
  if (exactLeft === exactRight) return 0
  return exactLeft < exactRight ? -1 : 1
}

const SORT_KINDS = [CELL.NUMBER, CELL.STRING, CELL.BOOLEAN, CELL.NESTED]

function compareKeys(first, second) {
  if (first.kind !== second.kind) return SORT_KINDS.indexOf(first.kind) - SORT_KINDS.indexOf(second.kind)
  if (first.kind === CELL.NUMBER) return compareNumbers(first.key, second.key)
  if (first.kind === CELL.BOOLEAN) return first.key - second.key
  return naturalCompare(first.key, second.key) || (first.key < second.key ? -1 : first.key > second.key ? 1 : 0)
}

function sortKey(value) {
  const kind = kindOf(value)
  if (kind === CELL.NUMBER) return { kind, key: value.text }
  if (kind === CELL.BOOLEAN) return { kind, key: Number(value) }
  return { kind, key: kind === CELL.STRING ? value : kind === CELL.NESTED ? stringifyExact(value) : '' }
}

function haystackOf(table) {
  if (!table.haystack) {
    table.haystack = table.rows.map((row) => table.columns
      .map((key) => {
        const value = cellValue(row, key)
        const kind = kindOf(value)
        return kind === CELL.MISSING ? '' : fullText(kind, value).toLowerCase()
      })
      .join(CELL_SEPARATOR))
  }
  return table.haystack
}

function matchingRows(table, query) {
  if (query === '') return Array.from({ length: table.rows.length }, (_, row) => row)
  const needle = query.toLowerCase()
  const haystack = haystackOf(table)
  const kept = []
  haystack.forEach((text, row) => {
    if (text.includes(needle)) kept.push(row)
  })
  return kept
}

function sortedRows(table, rows, sort) {
  const key = table.columns[sort.column]
  const withValues = []
  const empty = []
  for (const row of rows) {
    const value = cellValue(table.rows[row], key)
    const kind = kindOf(value)
    if (kind === CELL.MISSING || kind === CELL.NULL) empty.push(row)
    else withValues.push({ row, ...sortKey(value) })
  }
  const direction = sort.direction === SORT_DESCENDING ? -1 : 1
  withValues.sort((first, second) => direction * compareKeys(first, second))
  return [...withValues.map((entry) => entry.row), ...empty]
}

function sheetCell(value) {
  const kind = kindOf(value)
  if (kind === CELL.MISSING || kind === CELL.NULL) return ''
  return fullText(kind, value)
}

export function tableEngine(value, readExact) {
  const lists = findLists(value)
  let root = null
  let opened = { index: -1, table: null }
  let ordered = { key: null, rows: null }

  const tableAt = (index) => {
    if (opened.index !== index) {
      root ??= readExact()
      opened = { index, table: openTable(root, lists[index]) }
      ordered = { key: null, rows: null }
    }
    return opened.table
  }

  const rowsFor = (index, sort, query) => {
    const table = tableAt(index)
    const key = JSON.stringify([index, sort, query])
    if (ordered.key !== key) {
      const matched = matchingRows(table, query)
      ordered = { key, rows: sort ? sortedRows(table, matched, sort) : matched }
    }
    return ordered.rows
  }

  return {
    lists: () => lists,
    open: (index) => tableAt(index).view,
    order: (index, sort, query) => (sort || query !== '' ? Uint32Array.from(rowsFor(index, sort, query)) : null),
    cell: (index, row, column) => {
      const table = tableAt(index)
      const value = cellValue(table.rows[row], table.columns[column])
      const kind = kindOf(value)
      return kind === CELL.NESTED ? stringifyExact(value, 2) : fullText(kind, value)
    },
    sheet: (index, sort, query) => {
      const table = tableAt(index)
      const lines = rowsFor(index, sort, query).map((row) => sheetLine(table.columns.map((key) => sheetCell(cellValue(table.rows[row], key)))))
      return csvDocument([sheetLine(table.columns), ...lines])
    },
  }
}
