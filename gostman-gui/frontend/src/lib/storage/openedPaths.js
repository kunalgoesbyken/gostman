const waiting = []
let handler = null
let draining = false

async function drain() {
  if (draining) return
  draining = true
  while (handler !== null && waiting.length > 0) {
    const item = waiting.shift()
    try {
      await handler(item)
    } catch {
      continue
    }
  }
  draining = false
}

export function receiveOpenedPath(item) {
  waiting.push(item)
  drain()
}

export function handleOpenedPaths(next) {
  handler = next
  drain()
  return () => {
    if (handler === next) handler = null
  }
}
