import TOKEN_FORMATS from "../../../../scan/token_formats.json"
import { looksLikeCredential } from "../lib/secrets/credentialLook"
import { redactText } from "../lib/secrets/redact"
import { isSensitiveName } from "../lib/secrets/sensitiveNames"
import { BASE64_DECODE_CHARS, decodeBase64Text, encodeBase64Text, isRecord, isTextMime, mimeEssence } from "./harDocument"

export const MARKER = "REDACTED"

const COPY_MARKER = `{{${MARKER}}}`
const MAX_DEPTH = 100
const MAX_NAMES = 40
const MAX_NAME_LENGTH = 60
const FORMS_PER_SECRET = 24
const COPY_SCAN_BUDGET = 1e9
const COPY_SEPARATOR = "\u0000"
const SECRET_PROBE_NAME = "token"
const REMOVE = Symbol("remove")

const EXACT_SENSITIVE_NAMES = new Set(["sig", "sid", "otp", "assertion"])
const PARAMETER_ONLY_NAMES = new Set(["code"])
const SENSITIVE_NAME_PARTS = ["csrf", "xsrf", "saml", "jwt", "verifier"]
const KEPT_HEADERS = new Set(["www-authenticate", "proxy-authenticate"])
const KEPT_HEADER_PREFIXES = ["access-control-", ":"]
const DESCRIPTIVE_SUFFIXES = ["type", "length", "count", "expires", "expiresin", "expires_in", "expiry", "ttl"]
const AUTHORIZATION_SUFFIX = "authorization"
const URL_HEADERS = new Set([":path", "location", "content-location", "referer"])
const MULTIPART_BOUNDARY = /boundary="?([^";]+)"?/i
const PART_HEADER_END = /\r?\n\r?\n/
const PART_NAME = /\bname="([^"]*)"/i

const MIN_TOKEN_LENGTH = Math.min(...TOKEN_FORMATS.map((format) => Math.min(...format.prefixes.map((prefix) => prefix.length)) + format.minBody))
const TOKEN_CANDIDATE = new RegExp(`[A-Za-z0-9._-]{${MIN_TOKEN_LENGTH},}`, "g")
const BEARER_CANDIDATE = /\bbearer\s+([A-Za-z0-9._~+/=-]+)/gi
const PRIVATE_KEY_BLOCK = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g
const EDGE_PUNCTUATION = /^[._-]+|[._-]+$/g
const URL_START = /^[a-z][a-z0-9+.-]*:\/\//i

export const KINDS = [
  { id: "cookies", label: "Cookie values" },
  { id: "authorization", label: "Authorization headers" },
  { id: "headers", label: "Other sensitive headers" },
  { id: "query", label: "Query parameters" },
  { id: "form", label: "Form fields" },
  { id: "json", label: "JSON body fields" },
  { id: "userinfo", label: "Credentials inside URLs" },
  { id: "tokens", label: "Token-shaped values" },
  { id: "copies", label: "Copies of secrets elsewhere" },
  { id: "bodies", label: "Response bodies dropped" },
]

export const looksSensitive = (name, { parameter = false } = {}) => {
  const lowered = String(name).trim().toLowerCase()
  const isListed = isSensitiveName(lowered) || EXACT_SENSITIVE_NAMES.has(lowered) || SENSITIVE_NAME_PARTS.some((part) => lowered.includes(part))
  if (DESCRIPTIVE_SUFFIXES.some((suffix) => lowered.endsWith(suffix))) return false
  return isListed || (parameter && PARAMETER_ONLY_NAMES.has(lowered))
}

function createRecorder() {
  const counts = new Map(KINDS.map(({ id }) => [id, 0]))
  const names = new Map(KINDS.map(({ id }) => [id, new Set()]))
  const secrets = new Set()
  return {
    counts,
    names,
    secrets,
    total: 0,
    binary: 0,
    deep: 0,
    note(kind, name = "") {
      counts.set(kind, counts.get(kind) + 1)
      this.total += 1
      const label = String(name).slice(0, MAX_NAME_LENGTH)
      if (label !== "") names.get(kind).add(label)
    },
    secret(value) {
      const text = String(value)
      if (text !== MARKER && looksLikeCredential(SECRET_PROBE_NAME, text)) secrets.add(text)
    },
  }
}

const decoded = (text) => {
  try {
    return decodeURIComponent(text.replaceAll("+", " "))
  } catch {
    return text
  }
}

const isFilled = (value) => typeof value === "string" && value !== ""

function scrubTokens(text, recorder) {
  let result = text
  if (result.includes("-----BEGIN ")) {
    result = result.replace(PRIVATE_KEY_BLOCK, () => {
      recorder.note("tokens", "private key")
      return MARKER
    })
  }
  if (result.length >= MIN_TOKEN_LENGTH) {
    result = result.replace(TOKEN_CANDIDATE, (candidate) => {
      const core = candidate.replace(EDGE_PUNCTUATION, "")
      if (!looksLikeCredential("", core)) return candidate
      recorder.note("tokens")
      return candidate.replace(core, MARKER)
    })
  }
  if (/bearer/i.test(result)) {
    result = result.replace(BEARER_CANDIDATE, (match, token) => {
      if (!looksLikeCredential("", `Bearer ${token}`)) return match
      recorder.note("tokens", "bearer")
      return match.replace(token, MARKER)
    })
  }
  return result
}

function redactPairs(text, separator, kind, recorder) {
  return text
    .split(separator)
    .map((piece) => {
      const at = piece.indexOf("=")
      if (at < 0) return piece
      const name = decoded(piece.slice(0, at))
      const value = piece.slice(at + 1)
      if (value === "" || !looksSensitive(name, { parameter: true })) return piece
      recorder.note(kind, name)
      recorder.secret(decoded(value))
      return `${piece.slice(0, at + 1)}${MARKER}`
    })
    .join(separator)
}

function redactUserinfo(url, recorder) {
  const start = URL_START.exec(url)
  if (!start) return url
  const rest = url.slice(start[0].length)
  const authorityEnd = rest.search(/[/?#]/)
  const authority = authorityEnd < 0 ? rest : rest.slice(0, authorityEnd)
  const at = authority.lastIndexOf("@")
  if (at <= 0) return url
  recorder.note("userinfo", "user:password in URL")
  for (const part of authority.slice(0, at).split(":")) recorder.secret(decoded(part))
  return `${start[0]}${MARKER}${rest.slice(at)}`
}

function redactUrl(url, recorder) {
  const withoutUser = redactUserinfo(url, recorder)
  const hashAt = withoutUser.indexOf("#")
  const beforeHash = hashAt < 0 ? withoutUser : withoutUser.slice(0, hashAt)
  const fragment = hashAt < 0 ? "" : withoutUser.slice(hashAt)
  const queryAt = beforeHash.indexOf("?")
  const base = queryAt < 0 ? beforeHash : beforeHash.slice(0, queryAt)
  const query = queryAt < 0 ? "" : `?${redactPairs(beforeHash.slice(queryAt + 1), "&", "query", recorder)}`
  const hash = fragment.includes("=") ? `#${redactPairs(fragment.slice(1), "&", "query", recorder)}` : fragment
  return scrubTokens(`${base}${query}${hash}`, recorder)
}

function scrubText(text, recorder) {
  if (URL_START.test(text)) return redactUrl(text, recorder)
  const trimmed = text.trimStart()
  return trimmed.startsWith("{") || trimmed.startsWith("[") ? bodyText(text, "", recorder) : scrubTokens(text, recorder)
}

function copyValue(value, recorder, depth) {
  if (typeof value === "string") return scrubText(value, recorder)
  if (depth > MAX_DEPTH) {
    recorder.deep += 1
    return MARKER
  }
  if (Array.isArray(value)) return value.map((item) => copyValue(item, recorder, depth + 1))
  if (isRecord(value)) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, copyValue(item, recorder, depth + 1)]))
  return value
}

function copyRecord(source, handlers, recorder, depth) {
  const entries = []
  for (const [key, value] of Object.entries(source)) {
    const handler = handlers.get(key)
    const result = handler ? handler(value) : copyValue(value, recorder, depth + 1)
    if (result !== REMOVE) entries.push([key, result])
  }
  return Object.fromEntries(entries)
}

const listOf = (handler, recorder, depth) => (value) => {
  if (!Array.isArray(value)) return copyValue(value, recorder, depth + 1)
  return value.map((item) => (isRecord(item) ? handler(item) : copyValue(item, recorder, depth + 1)))
}

function cookiePair(header, recorder) {
  const parts = String(header).split(";").map((part) => part.trim()).filter(Boolean)
  return parts
    .map((part) => {
      const at = part.indexOf("=")
      const name = at < 0 ? "" : part.slice(0, at)
      const value = at < 0 ? part : part.slice(at + 1)
      if (value === "") return part
      recorder.note("cookies", name)
      recorder.secret(value)
      return name === "" ? MARKER : `${name}=${MARKER}`
    })
    .join("; ")
}

function setCookieLine(line, recorder) {
  const attributes = line.indexOf(";")
  const pair = attributes < 0 ? line : line.slice(0, attributes)
  const rest = attributes < 0 ? "" : line.slice(attributes)
  return `${cookiePair(pair, recorder)}${rest}`
}

const setCookieValue = (value, recorder) => value.split("\n").map((line) => setCookieLine(line, recorder)).join("\n")

function authorizationValue(value, recorder) {
  const space = value.search(/\s/)
  const credentials = space < 0 ? value : value.slice(space).trim()
  recorder.secret(credentials)
  return space < 0 ? MARKER : `${value.slice(0, space)} ${MARKER}`
}

function headerValue(name, value, recorder) {
  const lowered = name.trim().toLowerCase()
  if (!isFilled(value)) return value
  if (lowered === "cookie") return cookiePair(value, recorder)
  if (lowered === "set-cookie") return setCookieValue(value, recorder)
  if (URL_HEADERS.has(lowered)) return redactUrl(value, recorder)
  if (lowered.endsWith(AUTHORIZATION_SUFFIX)) {
    recorder.note("authorization", name)
    return authorizationValue(value, recorder)
  }
  if (!KEPT_HEADERS.has(lowered) && !KEPT_HEADER_PREFIXES.some((prefix) => lowered.startsWith(prefix)) && looksSensitive(name)) {
    recorder.note("headers", name)
    recorder.secret(value)
    return MARKER
  }
  return scrubText(value, recorder)
}

function nameValueHandler(recorder, depth, redact) {
  return (pair) => copyRecord(pair, new Map([["value", (value) => redact(pair.name, value)]]), recorder, depth)
}

const headerPair = (recorder, depth) => nameValueHandler(recorder, depth, (name, value) => (typeof value === "string" ? headerValue(String(name ?? ""), value, recorder) : copyValue(value, recorder, depth + 1)))

const cookieEntry = (recorder, depth) => nameValueHandler(recorder, depth, (name, value) => {
  if (!isFilled(value)) return value
  recorder.note("cookies", name ?? "")
  recorder.secret(value)
  return MARKER
})

const parameterPair = (kind, recorder, depth) => nameValueHandler(recorder, depth, (name, value) => {
  if (!isFilled(value)) return value
  if (!looksSensitive(String(name ?? ""), { parameter: true })) return scrubTokens(value, recorder)
  recorder.note(kind, name)
  recorder.secret(value)
  return MARKER
})

function redactJson(value, recorder, state, depth) {
  if (depth > MAX_DEPTH) {
    recorder.deep += 1
    return MARKER
  }
  if (Array.isArray(value)) return value.map((item) => redactJson(item, recorder, state, depth + 1))
  if (isRecord(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => {
      const flagged = state.flagged || looksSensitive(key)
      return [key, redactJson(item, recorder, { flagged, name: state.flagged ? state.name : key }, depth + 1)]
    }))
  }
  if (typeof value === "string") {
    if (!state.flagged || value === "") return scrubTokens(value, recorder)
    recorder.note("json", state.name)
    recorder.secret(value)
    return MARKER
  }
  if (typeof value === "number" && state.flagged) {
    recorder.note("json", state.name)
    return MARKER
  }
  return value
}

function multipartPart(part, recorder) {
  const headerEnd = PART_HEADER_END.exec(part)
  if (!headerEnd) return scrubTokens(part, recorder)
  const bodyStart = headerEnd.index + headerEnd[0].length
  const ending = part.endsWith("\r\n") ? "\r\n" : part.endsWith("\n") ? "\n" : ""
  const head = part.slice(0, bodyStart)
  const body = part.slice(bodyStart, part.length - ending.length)
  const name = PART_NAME.exec(head.slice(0, headerEnd.index))?.[1] ?? ""
  if (body === "" || !looksSensitive(name, { parameter: true })) return `${scrubTokens(head, recorder)}${scrubTokens(body, recorder)}${ending}`
  recorder.note("form", name)
  recorder.secret(body)
  return `${head}${MARKER}${ending}`
}

function multipartText(text, mime, recorder) {
  const boundary = MULTIPART_BOUNDARY.exec(String(mime ?? ""))?.[1]
  if (!boundary) return scrubTokens(text, recorder)
  const parts = text.split(`--${boundary}`)
  return parts.map((part, index) => (index === 0 || part.startsWith("--") ? part : multipartPart(part, recorder))).join(`--${boundary}`)
}

function bodyText(text, mime, recorder) {
  if (!isFilled(text)) return text
  const essence = mimeEssence(mime)
  const before = recorder.total
  if (essence === "application/x-www-form-urlencoded") return scrubTokens(redactPairs(text, "&", "form", recorder), recorder)
  if (essence === "multipart/form-data") return multipartText(text, mime, recorder)
  const trimmed = text.trimStart()
  if (essence.includes("json") || trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const redacted = redactJson(JSON.parse(text), recorder, { flagged: false, name: "" }, 0)
      if (recorder.total === before) return text
      return JSON.stringify(redacted, null, text.includes("\n") ? 2 : 0)
    } catch {
      return scrubTokens(text, recorder)
    }
  }
  return scrubTokens(text, recorder)
}

function postDataHandlers(postData, recorder, depth) {
  return new Map([
    ["params", listOf(parameterPair("form", recorder, depth + 1), recorder, depth)],
    ["text", (text) => bodyText(text, postData.mimeType, recorder)],
  ])
}

function contentHandlers(content, options, recorder) {
  if (options.dropBodies && isFilled(content.text)) {
    recorder.note("bodies")
    return new Map([["text", () => REMOVE], ["encoding", () => REMOVE]])
  }
  const isBase64 = String(content.encoding ?? "").toLowerCase() === "base64"
  const read = isBase64 ? (text) => base64Text(text, content.mimeType, recorder) : (text) => bodyText(text, content.mimeType, recorder)
  return new Map([["text", read]])
}

function base64Text(encoded, mime, recorder) {
  if (!isFilled(encoded)) return encoded
  const decoded = isTextMime(mimeEssence(mime)) && encoded.length <= BASE64_DECODE_CHARS ? decodeBase64Text(encoded) : null
  if (decoded === null) {
    recorder.binary += 1
    return encoded
  }
  const cleaned = bodyText(decoded, mime, recorder)
  return cleaned === decoded ? encoded : encodeBase64Text(cleaned)
}

const objectHandler = (build, recorder, depth) => (value) => (isRecord(value) ? copyRecord(value, build(value), recorder, depth + 1) : copyValue(value, recorder, depth + 1))

const urlHandler = (recorder) => (value) => (typeof value === "string" ? redactUrl(value, recorder) : value)

function requestHandlers(recorder) {
  return new Map([
    ["url", urlHandler(recorder)],
    ["headers", listOf(headerPair(recorder, 3), recorder, 2)],
    ["cookies", listOf(cookieEntry(recorder, 3), recorder, 2)],
    ["queryString", listOf(parameterPair("query", recorder, 3), recorder, 2)],
    ["postData", objectHandler((postData) => postDataHandlers(postData, recorder, 3), recorder, 2)],
  ])
}

function responseHandlers(options, recorder) {
  return new Map([
    ["redirectURL", urlHandler(recorder)],
    ["headers", listOf(headerPair(recorder, 3), recorder, 2)],
    ["cookies", listOf(cookieEntry(recorder, 3), recorder, 2)],
    ["content", objectHandler((content) => contentHandlers(content, options, recorder), recorder, 2)],
  ])
}

function sanitizeEntry(entry, options, recorder) {
  if (!isRecord(entry)) return copyValue(entry, recorder, 2)
  const handlers = new Map([
    ["request", objectHandler(() => requestHandlers(recorder), recorder, 1)],
    ["response", objectHandler(() => responseHandlers(options, recorder), recorder, 1)],
  ])
  return copyRecord(entry, handlers, recorder, 1)
}

function collectStrings(node, found, depth) {
  if (depth > MAX_DEPTH + 5) return
  const keys = Array.isArray(node) ? node.keys() : Object.keys(node)
  for (const key of keys) {
    const value = node[key]
    if (typeof value === "string") {
      if (value.length >= 8 && !value.includes(COPY_SEPARATOR)) found.push([node, key])
    } else if (typeof value === "object" && value !== null) {
      collectStrings(value, found, depth + 1)
    }
  }
}

const countOf = (text, needle) => text.split(needle).length - 1

function scrubCopies(document, recorder) {
  const secrets = [...recorder.secrets].sort((first, second) => second.length - first.length)
  const found = []
  collectStrings(document, found, 0)
  const joined = found.map(([node, key]) => node[key]).join(COPY_SEPARATOR)
  const allowed = Math.max(1, Math.floor(COPY_SCAN_BUDGET / (Math.max(joined.length, 1) * FORMS_PER_SECRET)))
  const checked = secrets.slice(0, allowed)
  const summary = { checked: checked.length, found: secrets.length, count: 0 }
  if (checked.length === 0 || found.length === 0) return summary
  const scrubbed = redactText(joined, checked.map((value) => ({ label: MARKER, value })))
  if (scrubbed === joined) return summary
  const pieces = scrubbed.split(COPY_SEPARATOR)
  if (pieces.length !== found.length) return summary
  summary.count = countOf(scrubbed, COPY_MARKER) - countOf(joined, COPY_MARKER)
  pieces.forEach((piece, index) => {
    const [node, key] = found[index]
    if (piece !== node[key]) node[key] = piece.replaceAll(COPY_MARKER, MARKER)
  })
  return summary
}

const reportOf = (recorder, copies) => {
  const counts = new Map(recorder.counts)
  counts.set("copies", copies.count)
  const kinds = KINDS.map(({ id, label }) => {
    const names = [...recorder.names.get(id)]
    return { id, label, count: counts.get(id), names: names.slice(0, MAX_NAMES), moreNames: Math.max(0, names.length - MAX_NAMES) }
  }).filter((kind) => kind.count > 0)
  return {
    kinds,
    total: kinds.reduce((sum, kind) => sum + kind.count, 0),
    copies,
    notInspected: recorder.binary,
    tooDeep: recorder.deep,
  }
}

export function sanitizeHar(document, { dropBodies = false } = {}) {
  const recorder = createRecorder()
  const options = { dropBodies }
  const log = document.log
  const entryList = log.entries
  let firstChanged = -1
  const entries = entryList.map((entry, index) => {
    const before = recorder.total
    const result = sanitizeEntry(entry, options, recorder)
    if (firstChanged < 0 && recorder.total !== before) firstChanged = index
    return result
  })
  const rest = copyRecord(log, new Map([["entries", () => REMOVE]]), recorder, 1)
  const output = copyRecord(document, new Map([["log", () => ({ ...rest, entries })]]), recorder, 0)
  const copies = scrubCopies(output, recorder)
  return { document: output, report: { ...reportOf(recorder, copies), firstChanged } }
}

export const sanitizedText = (document) => JSON.stringify(document, null, 2)
