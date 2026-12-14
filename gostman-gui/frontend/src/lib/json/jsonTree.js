const MAX_TREE_CHILDREN = 200
const MAX_TREE_NODES = 5000
const MAX_TREE_DEPTH = 200

const isContainer = (value) => value !== null && typeof value === 'object'

const hasEntries = (value) => (Array.isArray(value) ? value.length > 0 : Object.keys(value).length > 0)

export function deepestLevel(value, level = 0) {
  if (!isContainer(value) || !hasEntries(value)) return level - 1
  return Math.max(...Object.values(value).map((child) => deepestLevel(child, level + 1)))
}

const remainder = (count, noun) => `${count} more ${noun} not shown`

const DEEP_NOTE = 'deeper levels not shown'

const pointerStep = (key) => `/${String(key).replaceAll('~', '~0').replaceAll('/', '~1')}`

function trimTree(value, maxChildren = MAX_TREE_CHILDREN, maxNodes = MAX_TREE_NODES) {
  let budget = maxNodes
  let omitted = 0
  const paths = new WeakMap()

  function visit(node, path, depth) {
    if (!isContainer(node)) return node
    if (depth >= MAX_TREE_DEPTH) {
      omitted += 1
      return DEEP_NOTE
    }
    const isList = Array.isArray(node)
    const entries = isList ? node.map((item, index) => [index, item]) : Object.entries(node)
    const allowed = Math.max(Math.min(maxChildren, budget), 0)
    const kept = entries.slice(0, allowed)
    budget -= kept.length
    const copy = isList ? [] : {}
    paths.set(copy, path)
    kept.forEach(([key, item]) => {
      const trimmed = visit(item, path + pointerStep(key), depth + 1)
      if (isList) copy.push(trimmed)
      else copy[key] = trimmed
    })
    const hidden = entries.length - kept.length
    if (hidden > 0) {
      omitted += hidden
      if (isList) copy.push(remainder(hidden, 'items'))
      else copy['…'] = remainder(hidden, 'keys')
    }
    return copy
  }

  const trimmed = visit(value, '', 0)
  return { value: trimmed, omitted, paths }
}

const trimmedTrees = new WeakMap()

export function trimmedTree(value) {
  if (!trimmedTrees.has(value)) trimmedTrees.set(value, trimTree(value))
  return trimmedTrees.get(value)
}
