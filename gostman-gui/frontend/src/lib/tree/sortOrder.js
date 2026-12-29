import WORKSPACE_LIMITS from '../../../../../workspace/limits.json'

export const cleanOrder = (value) => (Number.isSafeInteger(value) && value > 0 ? value : 0)

export function compareOrder(first, second) {
  const firstOrder = cleanOrder(first.sortOrder)
  const secondOrder = cleanOrder(second.sortOrder)
  if (firstOrder === secondOrder) return 0
  if (firstOrder === 0) return 1
  if (secondOrder === 0) return -1
  return firstOrder - secondOrder
}

export const ORDER_STEP = WORKSPACE_LIMITS.orderStep

export const stepOrder = (index) => (index + 1) * ORDER_STEP

function risingKeepers(slots) {
  const tails = []
  const previous = new Array(slots.length).fill(-1)
  slots.forEach(({ order, forced }, index) => {
    if (forced || order <= 0) return
    let low = 0
    let high = tails.length
    while (low < high) {
      const middle = (low + high) >> 1
      if (slots[tails[middle]].order < order) low = middle + 1
      else high = middle
    }
    previous[index] = low > 0 ? tails[low - 1] : -1
    tails[low] = index
  })
  const kept = new Set()
  for (let at = tails.length > 0 ? tails[tails.length - 1] : -1; at >= 0; at = previous[at]) kept.add(at)
  return kept
}

export function placeInOrder(slots) {
  const kept = risingKeepers(slots)
  const orders = slots.map(({ order }, index) => (kept.has(index) ? order : 0))
  let runStart = 0
  for (let index = 0; index <= slots.length; index += 1) {
    if (index < slots.length && !kept.has(index)) continue
    const count = index - runStart
    if (count > 0) {
      const low = runStart > 0 ? orders[runStart - 1] : 0
      const step = index < slots.length ? Math.floor((orders[index] - low) / (count + 1)) : ORDER_STEP
      if (step < 1) return slots.map((_, place) => stepOrder(place))
      for (let offset = 0; offset < count; offset += 1) orders[runStart + offset] = low + step * (offset + 1)
    }
    runStart = index + 1
  }
  return orders
}
