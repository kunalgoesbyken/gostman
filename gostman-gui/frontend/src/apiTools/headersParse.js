import { KILOBYTE } from "../lib/byteUnits"

export const MAX_HEADER_CHARS = 524288
export const MAX_HEADER_COUNT = 1000

const STATUS_LINE = /^HTTP\/(\d(?:\.\d)?) (\d{3})(?: (.*))?$/
const REQUEST_LINE = /^([A-Za-z]+) (\S+) HTTP\/\d(?:\.\d)?$/
const TOKEN = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/
const BYTE_ORDER_MARK = "﻿"

const RESPONSE_ONLY = new Set([
  "server", "set-cookie", "etag", "last-modified", "location", "www-authenticate", "age", "expires", "accept-ranges", "retry-after", "x-powered-by",
  "strict-transport-security", "content-security-policy", "content-security-policy-report-only", "x-frame-options", "x-content-type-options", "referrer-policy",
  "permissions-policy", "cross-origin-opener-policy", "cross-origin-embedder-policy", "cross-origin-resource-policy", "alt-svc", "server-timing", "allow",
  "access-control-allow-origin", "access-control-allow-credentials", "access-control-allow-methods", "access-control-allow-headers", "access-control-expose-headers",
  "access-control-max-age", "content-range", "via", "clear-site-data", ":status",
])

const REQUEST_ONLY = new Set([
  "host", "user-agent", "authorization", "cookie", "accept", "accept-encoding", "accept-language", "origin", "referer", "if-none-match", "if-modified-since",
  "if-match", "if-unmodified-since", "range", "expect", "te", "upgrade-insecure-requests", "sec-fetch-site", "sec-fetch-mode", "sec-fetch-dest", "sec-fetch-user",
  "x-forwarded-for", "x-forwarded-proto", "forwarded", "x-requested-with", "access-control-request-method", "access-control-request-headers", ":method", ":authority", ":path",
])

export const KIND_RESPONSE = "response"
export const KIND_REQUEST = "request"
export const KIND_UNKNOWN = "unknown"

const isHeaderName = (name) => TOKEN.test(name) || (name.startsWith(":") && TOKEN.test(name.slice(1)))

const startOf = (line) => {
  const status = STATUS_LINE.exec(line)
  if (status) return { type: KIND_RESPONSE, version: status[1], code: Number(status[2]), reason: (status[3] || "").trim() }
  const request = REQUEST_LINE.exec(line)
  if (request) return { type: KIND_REQUEST, method: request[1].toUpperCase(), target: request[2] }
  return null
}

const splitBlocks = (lines) => {
  const blocks = []
  let current = null
  let ignored = 0
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    const blank = line.trim() === ""
    if (current === null) {
      if (blank) continue
      const start = startOf(line.trim())
      if (!start && blocks.length > 0) {
        ignored = lines.slice(index).filter((rest) => rest.trim() !== "").length
        break
      }
      current = { start, rows: start ? [] : [{ text: line, number: index + 1 }] }
    } else if (blank) {
      blocks.push(current)
      current = null
    } else {
      current.rows.push({ text: line, number: index + 1 })
    }
  }
  if (current) blocks.push(current)
  return { blocks, ignored }
}

const readRows = (rows, warnings) => {
  const headers = []
  for (const { text, number } of rows) {
    if (/^[ \t]/.test(text) && headers.length > 0) {
      headers[headers.length - 1].value += ` ${text.trim()}`
      continue
    }
    const colon = text.indexOf(":", text.startsWith(":") ? 1 : 0)
    const name = colon > 0 ? text.slice(0, colon).trim() : ""
    if (!isHeaderName(name)) {
      warnings.push(`Line ${number} is not a header (it needs a name, a colon and a value), so it was skipped.`)
      continue
    }
    if (text.slice(0, colon) !== name) warnings.push(`Line ${number} has a space around the name. Servers reject that, so check the paste.`)
    if (headers.length >= MAX_HEADER_COUNT) {
      warnings.push(`Stopped after ${MAX_HEADER_COUNT} headers.`)
      break
    }
    headers.push({ name, value: text.slice(colon + 1).trim() })
  }
  return headers
}

export const kindOf = (start, headers) => {
  if (start) return start.type
  const names = new Set(headers.map((header) => header.name.toLowerCase()))
  const response = [...names].some((name) => RESPONSE_ONLY.has(name))
  const request = [...names].some((name) => REQUEST_ONLY.has(name))
  if (response) return KIND_RESPONSE
  return request ? KIND_REQUEST : KIND_UNKNOWN
}

const EMPTY = { kind: KIND_UNKNOWN, status: null, requestLine: null, headers: [], responseCount: 0, ignoredLines: 0, warnings: [], error: "" }

export function parseHeaderBlock(text) {
  const source = String(text ?? "").replace(BYTE_ORDER_MARK, "")
  if (source.length > MAX_HEADER_CHARS) return { ...EMPTY, error: `That paste is over ${MAX_HEADER_CHARS / KILOBYTE} KB. Paste only the header lines.` }
  const { blocks, ignored } = splitBlocks(source.split(/\r\n|\r|\n/))
  if (blocks.length === 0) return EMPTY
  const chosen = [...blocks].reverse().find((block) => block.start?.type === KIND_RESPONSE) || blocks[blocks.length - 1]
  const responseCount = blocks.filter((block) => block.start?.type === KIND_RESPONSE).length
  const warnings = []
  const headers = readRows(chosen.rows, warnings)
  const start = chosen.start
  return {
    kind: kindOf(start, headers),
    status: start?.type === KIND_RESPONSE ? start : null,
    requestLine: start?.type === KIND_REQUEST ? start : null,
    headers,
    responseCount,
    ignoredLines: ignored,
    warnings,
    error: "",
  }
}

export const valuesOf = (headers, name) => headers.filter((header) => header.name.toLowerCase() === name).map((header) => header.value)

export const firstValue = (headers, name) => valuesOf(headers, name)[0]

export const hasHeader = (headers, name) => headers.some((header) => header.name.toLowerCase() === name)

export const headersFromEngine = (entries) => [...entries]
  .map((entry, index) => ({ name: String(entry.key), value: String(entry.value), index }))
  .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase(), "en") || a.index - b.index)
  .map(({ name, value }) => ({ name, value }))

export const headersToText = (headers) => headers.map((header) => `${header.name}: ${header.value}`).join("\n")
