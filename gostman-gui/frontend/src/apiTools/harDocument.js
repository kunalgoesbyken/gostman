import { stringOr } from "../lib/dataUtils"

export const MAX_HAR_CHARS = 50 * 1024 * 1024
export const MAX_HAR_MB = 50
export const MAX_ROWS = 1000

const BODY_DISPLAY_CHARS = 100000
const PRETTY_JSON_CHARS = 1000000
export const BASE64_DECODE_CHARS = 8000000
const BASE64_CHUNK = 8192
const BYTE_ORDER_MARK = "﻿"

export const NOT_A_HAR = "This JSON is not a HAR file. A HAR file is an object with a log, and the log has an entries list."

const STATIC_MIME_PREFIXES = ["image/", "font/", "audio/", "video/", "text/css", "text/javascript", "application/javascript", "application/x-javascript", "application/font", "application/x-font", "application/vnd.ms-fontobject", "application/wasm", "application/x-shockwave-flash"]
const STATIC_RESOURCE_TYPES = new Set(["stylesheet", "script", "image", "font", "media"])

const TEXT_MIME_HINTS = ["json", "xml", "javascript", "ecmascript", "html", "css", "csv", "yaml", "x-www-form-urlencoded", "graphql", "svg"]

const KIND_BY_RESOURCE_TYPE = { document: "html", stylesheet: "css", script: "js", image: "img", font: "font", media: "media", xhr: "xhr", fetch: "fetch", websocket: "ws", eventsource: "sse", manifest: "json" }

const KIND_BY_MIME = [
  ["html", "html"],
  ["json", "json"],
  ["javascript", "js"],
  ["ecmascript", "js"],
  ["css", "css"],
  ["xml", "xml"],
  ["wasm", "wasm"],
]

export const TIMING_NAMES = ["blocked", "dns", "connect", "ssl", "send", "wait", "receive"]

export const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value)

export const recordsOf = (value) => (Array.isArray(value) ? value.filter(isRecord) : [])

const numberOf = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null)

export function parseHar(source) {
  const document = typeof source === "string" ? parseText(source) : source
  const log = isRecord(document) ? document.log : null
  if (!isRecord(log) || !Array.isArray(log.entries)) throw new Error(NOT_A_HAR)
  return document
}

function parseText(text) {
  if (text.length > MAX_HAR_CHARS) throw new Error(`This file is larger than ${MAX_HAR_MB} MB, which is more than this page reads. Cut it down in the browser's network panel or filter it first.`)
  const clean = text.startsWith(BYTE_ORDER_MARK) ? text.slice(1) : text
  if (clean.trim() === "") throw new Error("There is nothing to read yet. Open a .har file or paste its contents.")
  try {
    return JSON.parse(clean)
  } catch (error) {
    throw new Error(`This is not valid JSON, so it cannot be a HAR file (${error.message}).`)
  }
}

export const mimeEssence = (mime) => stringOr(mime).split(";")[0].trim().toLowerCase()

export function isStaticAsset(mime, resourceType) {
  const essence = mimeEssence(mime)
  return STATIC_MIME_PREFIXES.some((prefix) => essence.startsWith(prefix)) || (essence === "" && STATIC_RESOURCE_TYPES.has(resourceType))
}

function kindOf(mime, resourceType) {
  const essence = mimeEssence(mime)
  if (essence.startsWith("image/")) return "img"
  if (essence.startsWith("font/") || essence.includes("font")) return "font"
  if (essence.startsWith("video/") || essence.startsWith("audio/")) return "media"
  const byMime = KIND_BY_MIME.find(([hint]) => essence.includes(hint))
  if (byMime) return byMime[1]
  if (essence.startsWith("text/")) return "text"
  return (Object.hasOwn(KIND_BY_RESOURCE_TYPE, resourceType) && KIND_BY_RESOURCE_TYPE[resourceType]) || "other"
}

function addressOf(url) {
  try {
    const { host, pathname, search } = new URL(url)
    return { host, path: pathname + search }
  } catch {
    return { host: "", path: url }
  }
}

function transferSize(entry, response) {
  const transferred = numberOf(entry._transferSize) ?? numberOf(response._transferSize)
  if (transferred !== null && transferred >= 0) return transferred
  const body = numberOf(response.bodySize)
  const headers = numberOf(response.headersSize)
  if (body !== null && body >= 0) return body + (headers !== null && headers >= 0 ? headers : 0)
  const content = numberOf(record(response.content).size)
  return content !== null && content > 0 ? content : 0
}

const record = (value) => (isRecord(value) ? value : {})

export function entryRows(document) {
  const rows = []
  let skipped = 0
  for (const entry of document.log.entries) {
    if (!isRecord(entry) || !isRecord(entry.request)) {
      skipped += 1
      continue
    }
    rows.push(rowOf(entry, rows.length))
  }
  return { rows, skipped }
}

function rowOf(entry, index) {
  const request = entry.request
  const response = record(entry.response)
  const content = record(response.content)
  const url = stringOr(request.url)
  const method = stringOr(request.method).trim() || "GET"
  const status = numberOf(response.status) ?? 0
  const mime = mimeEssence(content.mimeType)
  const resourceType = stringOr(entry._resourceType)
  const { host, path } = addressOf(url)
  const started = Date.parse(stringOr(entry.startedDateTime))
  const time = numberOf(entry.time)
  return {
    index,
    entry,
    method,
    url,
    host,
    path,
    status,
    statusText: stringOr(response.statusText),
    mime,
    kind: kindOf(mime, resourceType),
    isStatic: isStaticAsset(mime, resourceType),
    size: transferSize(entry, response),
    time: time !== null && time > 0 ? time : 0,
    started: Number.isNaN(started) ? null : started,
    failed: status === 0 || status >= 400,
    search: `${method} ${status} ${url} ${mime}`.toLowerCase(),
  }
}

export function filterRows(rows, { text = "", hideStatic = false }) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  return rows.filter((row) => !(hideStatic && row.isStatic) && words.every((word) => row.search.includes(word)))
}

const requestIdentity = (row) => `${row.method} ${row.url}\n${stringOr(record(row.entry.request.postData).text)}`

export function uniqueRows(rows) {
  const seen = new Set()
  const kept = rows.filter((row) => {
    const identity = requestIdentity(row)
    if (seen.has(identity)) return false
    seen.add(identity)
    return true
  })
  return { rows: kept, duplicates: rows.length - kept.length }
}

export function summarize(rows) {
  let size = 0
  let failed = 0
  let first = Infinity
  let last = -Infinity
  let summed = 0
  for (const row of rows) {
    size += row.size
    summed += row.time
    if (row.failed) failed += 1
    if (row.started !== null) {
      first = Math.min(first, row.started)
      last = Math.max(last, row.started + row.time)
    }
  }
  return { entries: rows.length, size, time: Number.isFinite(first) ? last - first : summed, failed }
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export const formatCount = (count) => String(count).replace(/\B(?=(\d{3})+(?!\d))/g, ",")

export function formatMs(ms) {
  if (ms < 1) return "0 ms"
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${(ms / 1000).toFixed(2)} s`
}

export const pairsOf = (value) => recordsOf(value).map((item) => ({ name: String(item.name ?? ""), value: String(item.value ?? "") }))

export function decodeBase64Text(encoded) {
  try {
    const binary = atob(encoded)
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(binary, (character) => character.charCodeAt(0)))
  } catch {
    return null
  }
}

export const isTextMime = (mime) => mime === "" || mime.startsWith("text/") || TEXT_MIME_HINTS.some((hint) => mime.includes(hint))

function prettyJson(text, mime) {
  const trimmed = text.trimStart()
  const looksJson = mime.includes("json") || trimmed.startsWith("{") || trimmed.startsWith("[")
  if (!looksJson || text.length > PRETTY_JSON_CHARS) return text
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return text
  }
}

function shown(text, mime) {
  const full = prettyJson(text, mime)
  const truncated = full.length > BODY_DISPLAY_CHARS
  return { text: truncated ? full.slice(0, BODY_DISPLAY_CHARS) : full, truncated, total: full.length }
}

export function encodeBase64Text(text) {
  const bytes = new TextEncoder().encode(text)
  let binary = ""
  for (let start = 0; start < bytes.length; start += BASE64_CHUNK) binary += String.fromCharCode(...bytes.subarray(start, start + BASE64_CHUNK))
  return btoa(binary)
}

export function responseBody(content) {
  const mime = mimeEssence(content.mimeType)
  const text = stringOr(content.text)
  if (text === "") return { state: "empty", note: content.size > 0 ? `No body was saved in the file (the response was ${formatBytes(content.size)}).` : "No body." }
  if (stringOr(content.encoding).toLowerCase() !== "base64") return { state: "text", ...shown(text, mime) }
  if (!isTextMime(mime)) return { state: "binary", note: `Binary body (${mime || "unknown type"}), stored as base64. It is not decoded here.` }
  if (text.length > BASE64_DECODE_CHARS) return { state: "binary", note: "This base64 body is too large to decode on this page." }
  const decoded = decodeBase64Text(text)
  return decoded === null ? { state: "binary", note: "This body is stored as base64 and is not valid text, so it is not shown." } : { state: "text", ...shown(decoded, mime) }
}

export function requestBody(postData) {
  if (!isRecord(postData)) return { state: "empty", note: "No body." }
  const mime = mimeEssence(postData.mimeType)
  const text = stringOr(postData.text)
  if (text !== "") return { state: "text", ...shown(text, mime) }
  const params = recordsOf(postData.params)
  if (params.length === 0) return { state: "empty", note: "No body." }
  const lines = params.map((param) => `${stringOr(param.name)}=${param.fileName ? `(file ${stringOr(param.fileName)})` : stringOr(param.value)}`)
  return { state: "text", ...shown(lines.join("\n"), "") }
}

export function timingRows(timings) {
  const source = record(timings)
  return TIMING_NAMES.map((name) => {
    const value = numberOf(source[name])
    return { name, value: value === null || value < 0 ? null : value }
  })
}

export function timingTotal(rows) {
  return rows.filter((row) => row.name !== "ssl" && row.value !== null).reduce((sum, row) => sum + row.value, 0)
}

export function harFileName(name) {
  const base = stringOr(name).replace(/\.(har|json)$/i, "").trim()
  return base === "" ? "capture" : base
}
