export const NO_TIMEOUT_MS = -1
export const HOSTED_RELAY_TIMEOUT_SECONDS = 30

const LARGEST_TIMEOUT_MS = Number.MAX_SAFE_INTEGER

export const hasOwnTimeout = (timeoutMs) => timeoutMs > 0 || timeoutMs === NO_TIMEOUT_MS

export const waitsForever = (timeoutMs) => timeoutMs === NO_TIMEOUT_MS

export function cleanTimeoutMs(value) {
  const milliseconds = Math.trunc(Number(value))
  if (milliseconds === NO_TIMEOUT_MS) return NO_TIMEOUT_MS
  return Number.isFinite(milliseconds) && milliseconds > 0 ? Math.min(milliseconds, LARGEST_TIMEOUT_MS) : 0
}

export const timeoutFromText = (text) => Math.max(0, cleanTimeoutMs(text))

export function appliedTimeoutMs(ownTimeoutMs, { noRequestTimeout, requestTimeoutSeconds }) {
  if (hasOwnTimeout(ownTimeoutMs)) return ownTimeoutMs
  return noRequestTimeout ? NO_TIMEOUT_MS : requestTimeoutSeconds * 1000
}
