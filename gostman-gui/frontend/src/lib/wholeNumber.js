export const wholeNumber = (text, lowest = 0, highest = Number.MAX_SAFE_INTEGER) => (
  Math.min(Math.max(Math.trunc(Number(text)) || 0, lowest), highest)
)
