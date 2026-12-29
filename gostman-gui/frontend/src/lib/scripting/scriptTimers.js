const isThenable = (value) => typeof value?.then === 'function'

export function createTimers(tracker) {
  const releases = new Map()

  const clear = (id) => {
    globalThis.clearTimeout(id)
    releases.get(id)?.()
    releases.delete(id)
  }

  const scheduler = (schedule, repeats) => (callback, delay, ...args) => {
    if (typeof callback !== 'function') return schedule(callback, delay, ...args)
    const id = schedule(() => {
      let isDone = !repeats
      try {
        const outcome = callback(...args)
        if (isThenable(outcome)) tracker.watch(Promise.resolve(outcome))
      } catch (error) {
        tracker.fail(error)
        isDone = true
      } finally {
        if (isDone) clear(id)
      }
    }, delay)
    releases.set(id, tracker.hold())
    return id
  }

  return {
    setTimeout: scheduler(globalThis.setTimeout.bind(globalThis), false),
    setInterval: scheduler(globalThis.setInterval.bind(globalThis), true),
    clearTimeout: clear,
    clearInterval: clear,
  }
}
