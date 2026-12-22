export const RESPONSE_SLOTS = 2

export function remember(held, id) {
  const at = held.indexOf(id)
  if (at !== -1) held.splice(at, 1)
  held.unshift(id)
  held.splice(RESPONSE_SLOTS)
}
