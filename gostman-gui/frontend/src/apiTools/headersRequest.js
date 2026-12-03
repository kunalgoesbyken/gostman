import { KIND_REQUEST, firstValue } from "./headersParse"
import { savedRequest } from "./requests"

const SKIPPED = new Set(["connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade", "host", "content-length"])

export const isSendable = (name) => !name.startsWith(":") && !SKIPPED.has(name.toLowerCase())

const targetUrl = (parsed) => {
  const host = firstValue(parsed.headers, "host") ?? firstValue(parsed.headers, ":authority")
  const target = parsed.requestLine?.target ?? firstValue(parsed.headers, ":path") ?? ""
  const scheme = firstValue(parsed.headers, ":scheme") === "http" ? "http" : "https"
  if (/^https?:\/\//i.test(target)) return target
  if (!host) return ""
  return `${scheme}://${host}${target.startsWith("/") ? target : ""}`
}

export const requestFromHeaders = (parsed) => {
  const rows = parsed.headers.filter((header) => isSendable(header.name)).map(({ name, value }) => ({ key: name, value, enabled: true }))
  const method = parsed.requestLine?.method ?? firstValue(parsed.headers, ":method") ?? "GET"
  return savedRequest({ method, url: targetUrl(parsed), headers: JSON.stringify(rows) })
}

export const requestForUrl = (url) => savedRequest({ method: "GET", url })

export const looksLikeRequest = (parsed) => parsed.kind === KIND_REQUEST && parsed.headers.length > 0
