import { normalizeRequest } from "../lib/request/request"

const MAX_NAME_LENGTH = 80

function pathOf(url) {
  try {
    const { host, pathname } = new URL(url)
    return pathname === "/" ? host : pathname
  } catch {
    return url
  }
}

export const requestName = (method, url) => `${method} ${pathOf(url)}`.slice(0, MAX_NAME_LENGTH)

export const savedRequest = (raw, name = requestName(raw.method || "GET", raw.url || "")) => normalizeRequest({ ...raw, id: crypto.randomUUID(), name })
