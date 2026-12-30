import { diffArrays } from 'diff'

const MAX_EDIT_LENGTH = 2000

const splitLines = (text) => {
  if (!text) return []
  const lines = text.split('\n')
  if (lines[lines.length - 1] === '') lines.pop()
  return lines
}

function commonEdges(a, b) {
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1
  let end = 0
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end += 1
  return { start, end }
}

const tag = (marker, lines) => lines.map((text) => ({ marker, text }))

function replaceMiddle(a, b) {
  const { start, end } = commonEdges(a, b)
  return [...tag(' ', a.slice(0, start)), ...tag('-', a.slice(start, a.length - end)), ...tag('+', b.slice(start, b.length - end)), ...tag(' ', a.slice(a.length - end))]
}

function unmatchedCount(a, b) {
  const inA = new Set(a)
  const inB = new Set(b)
  return a.filter((line) => !inB.has(line)).length + b.filter((line) => !inA.has(line)).length
}

export function diffLines(before, after) {
  const a = splitLines(before)
  const b = splitLines(after)
  const parts = diffArrays(a, b, { oneChangePerToken: true, maxEditLength: MAX_EDIT_LENGTH + unmatchedCount(a, b) })
  if (!parts) return replaceMiddle(a, b)
  return parts.map((part) => ({ marker: part.added ? '+' : part.removed ? '-' : ' ', text: part.value[0] }))
}

export function withContext(lines, context) {
  const keep = new Array(lines.length).fill(false)
  lines.forEach((line, index) => {
    if (line.marker === ' ') return
    for (let k = Math.max(0, index - context); k <= Math.min(lines.length - 1, index + context); k += 1) keep[k] = true
  })
  const out = []
  let skipping = false
  lines.forEach((line, index) => {
    if (keep[index]) {
      skipping = false
      out.push(line)
    } else if (!skipping) {
      skipping = true
      out.push({ marker: '@', text: '...' })
    }
  })
  return out
}

export function unifiedLines(before, after, context = 4) {
  const lines = diffLines(before, after)
  if (lines.every((line) => line.marker === ' ')) return []
  return withContext(lines, context).map((line) => (line.marker === '@' ? { marker: '@', text: '@@ ... @@' } : { marker: line.marker, text: line.marker + line.text }))
}
