export const CLOSING_KEYS = ['Escape', 'Tab']

const FOCUS_STEPS = { ArrowDown: 1, ArrowUp: -1 }

export function menuTargetIndex(key, current, count) {
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  const step = FOCUS_STEPS[key]
  return step ? (current + step + count) % count : -1
}
