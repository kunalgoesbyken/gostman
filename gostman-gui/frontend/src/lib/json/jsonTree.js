export const MAX_TREE_ROWS = 100_000
const MAX_TREE_VISITS = 500_000
const MAX_TREE_DEPTH = 200

export const DEEP_NOTE = 'deeper levels not shown'

export const ROW_OPEN = 'open'
export const ROW_EMPTY = 'empty'
export const ROW_VALUE = 'value'
export const ROW_CLOSE = 'close'

const isContainer = (value) => value !== null && typeof value === 'object'

const sizeOf = (value) => (Array.isArray(value) ? value.length : Object.keys(value).length)

export function deepestLevel(value) {
  let deepest = -1
  let visits = 0
  const nodes = [value]
  const levels = [0]
  while (nodes.length > 0 && visits < MAX_TREE_VISITS) {
    const node = nodes.pop()
    const level = levels.pop()
    visits += 1
    if (!isContainer(node) || level >= MAX_TREE_DEPTH || sizeOf(node) === 0) continue
    deepest = Math.max(deepest, level)
    for (const child of Object.values(node)) {
      nodes.push(child)
      levels.push(level + 1)
    }
  }
  return deepest
}

const pointerStep = (key) => `/${String(key).replaceAll('~', '~0').replaceAll('/', '~1')}`

const makeRow = (type, level, parent, field, path, isLast, isList = false, value = null) => (
  { index: 0, type, level, parent, field, path, isLast, isList, isOpen: false, value }
)

const closeOf = ({ level, index, path, isLast, isList }) => makeRow(ROW_CLOSE, level, index, undefined, path, isLast, isList)

export function treeRows(root, isOpen, maxRows = MAX_TREE_ROWS) {
  const rows = []
  const frames = []
  let omitted = 0

  const emit = (entry) => {
    entry.index = rows.length
    rows.push(entry)
    return entry
  }

  const enter = (node, field, level, parent, parentPath, key, isLast) => {
    if (!isContainer(node)) {
      emit(makeRow(ROW_VALUE, level, parent, field, '', isLast, false, node))
      return
    }
    if (level >= MAX_TREE_DEPTH) {
      omitted += 1
      emit(makeRow(ROW_VALUE, level, parent, field, '', isLast, false, DEEP_NOTE))
      return
    }
    const path = key === undefined ? parentPath : parentPath + pointerStep(key)
    const isList = Array.isArray(node)
    const keys = isList ? null : Object.keys(node)
    const size = isList ? node.length : keys.length
    if (size === 0) {
      emit(makeRow(ROW_EMPTY, level, parent, field, path, isLast, isList))
      return
    }
    const open = emit(makeRow(ROW_OPEN, level, parent, field, path, isLast, isList))
    open.isOpen = isOpen(path, level)
    if (open.isOpen) frames.push({ node, keys, size, next: 0, open })
  }

  enter(root, undefined, 0, -1, '', undefined, true)
  while (frames.length > 0) {
    const frame = frames[frames.length - 1]
    if (frame.next === frame.size) {
      frames.pop()
      emit(closeOf(frame.open))
      continue
    }
    if (rows.length >= maxRows) {
      for (const pending of frames) omitted += pending.size - pending.next
      break
    }
    const at = frame.next
    frame.next += 1
    const key = frame.keys ? frame.keys[at] : at
    enter(frame.node[key], frame.keys ? key : undefined, frame.open.level + 1, frame.open.index, frame.open.path, key, at === frame.size - 1)
  }
  while (frames.length > 0) emit(closeOf(frames.pop().open))
  return { rows, omitted }
}

export function valueKind(value) {
  if (value === null) return 'null'
  if (typeof value === 'string') return 'string'
  if (typeof value === 'boolean') return 'boolean'
  if (typeof value === 'number') return 'number'
  return 'other'
}

export const valueText = (value) => (typeof value === 'string' ? `"${value}"` : String(value))
