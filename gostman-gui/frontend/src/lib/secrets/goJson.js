import { exactEntries, exactObject, isExactNumber, stringifyExact } from '../json/exactJson'

const GO_ESCAPES = [['<', '\\u003c'], ['>', '\\u003e'], ['&', '\\u0026'], ['\u2028', '\\u2028'], ['\u2029', '\\u2029']]

export function byCodePoint(first, second) {
  const left = first[Symbol.iterator]()
  const right = second[Symbol.iterator]()
  for (;;) {
    const next = left.next()
    const other = right.next()
    if (next.done || other.done) return Number(!next.done) - Number(!other.done)
    const difference = next.value.codePointAt(0) - other.value.codePointAt(0)
    if (difference !== 0) return difference
  }
}

function sortedNode(node) {
  if (Array.isArray(node)) return node.map(sortedNode)
  if (node === null || typeof node !== 'object' || isExactNumber(node)) return node
  return exactObject(exactEntries(node).sort(([first], [second]) => byCodePoint(first, second)).map(([name, member]) => [name, sortedNode(member)]))
}

export const goJsonText = (document) => GO_ESCAPES.reduce((text, [from, to]) => text.split(from).join(to), stringifyExact(sortedNode(document)))
