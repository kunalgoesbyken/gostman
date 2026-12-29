export const LEAVE_STOP_LIMIT_MS = 3000

const parts = new Set()
let departures = 0

export function watchForLeaving() {
  const before = departures
  return () => departures !== before
}

export function onLeaveWorkspace(part) {
  parts.add(part)
  return () => {
    parts.delete(part)
  }
}

const withinLimit = (work) => new Promise((resolve) => {
  const timer = setTimeout(resolve, LEAVE_STOP_LIMIT_MS)
  Promise.resolve().then(work).catch(() => {}).finally(() => {
    clearTimeout(timer)
    resolve()
  })
})

export async function leaveWorkspaceThen(change) {
  departures += 1
  const leaving = [...parts]
  try {
    await Promise.all(leaving.map(({ stop }) => stop && withinLimit(stop)))
    await Promise.all(leaving.map(({ save }) => save?.()))
    const result = await change()
    leaving.forEach(({ clear }) => clear?.())
    return result
  } finally {
    leaving.forEach(({ resume }) => resume?.())
  }
}
