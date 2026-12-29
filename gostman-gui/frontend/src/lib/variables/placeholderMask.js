import { replacePlaceholders } from './placeholders'

const PLACEHOLDER_TOKEN = 'gostmanph'
const MASKED_PLACEHOLDER = new RegExp(String.raw`${PLACEHOLDER_TOKEN}(\d+)x`, 'g')

export function maskPlaceholders(text) {
  const originals = []
  const spans = []
  let growth = 0
  const masked = replacePlaceholders(text, (placeholder, name, index) => {
    const token = `${PLACEHOLDER_TOKEN}${originals.push(placeholder) - 1}x`
    const start = index + growth
    growth += token.length - placeholder.length
    spans.push({ start, end: start + token.length, index, growth })
    return token
  })
  const originalOffset = (offset) => {
    const span = spans.findLast(({ start }) => start <= offset)
    if (!span) return offset
    return offset < span.end ? span.index : offset - span.growth
  }
  const restore = (restored) => restored.replace(MASKED_PLACEHOLDER, (token, index) => originals[index] ?? token)
  return { masked, restore, originalOffset }
}
