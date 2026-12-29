import { firstValue, hasHeader, valuesOf } from "./headersParse"
import { SECOND_MS } from "../lib/time"

export const LEVEL_GOOD = "good"
export const LEVEL_WARN = "warn"
export const LEVEL_MISSING = "missing"
export const LEVEL_INFO = "info"

const YEAR_SECONDS = 31536000
const VERSION_HINT = /\d+\.\d+|\/\d/

const item = (level, title, detail) => ({ level, title, detail })

const splitOutsideQuotes = (text, separator) => {
  const parts = []
  let current = ""
  let quoted = false
  for (const char of text) {
    if (char === '"') quoted = !quoted
    if (char === separator && !quoted) {
      parts.push(current)
      current = ""
    } else {
      current += char
    }
  }
  parts.push(current)
  return parts.map((part) => part.trim()).filter(Boolean)
}

const unquote = (value) => (value.length >= 2 && value.startsWith('"') && value.endsWith('"') ? value.slice(1, -1) : value)

export const parseDirectives = (values, separator = ",") => {
  const directives = new Map()
  for (const value of values) {
    for (const part of splitOutsideQuotes(value, separator)) {
      const equals = part.indexOf("=")
      const name = (equals < 0 ? part : part.slice(0, equals)).trim().toLowerCase()
      if (name && !directives.has(name)) directives.set(name, equals < 0 ? "" : unquote(part.slice(equals + 1).trim()))
    }
  }
  return directives
}

const isWholeNumber = (text) => /^\d+$/.test(text)

const UNITS = [
  ["year", 31536000],
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
  ["second", 1],
]

export function durationText(seconds) {
  if (seconds === 0) return "0 seconds"
  const [unit, size] = UNITS.find(([, length]) => seconds >= length)
  const count = Math.floor(seconds / size)
  return `${count} ${unit}${count === 1 ? "" : "s"}`
}

const secondsText = (seconds) => (seconds >= 60 ? `${seconds} seconds (about ${durationText(seconds)})` : `${seconds} seconds`)

function hstsCheck(headers) {
  const value = firstValue(headers, "strict-transport-security")
  if (value === undefined) return item(LEVEL_MISSING, "Strict-Transport-Security", "Without it, a browser first tries plain http on every new visit, which a network attacker can intercept. This header makes it use https only. It is ignored when the response itself arrives over plain http.")
  const directives = parseDirectives([value], ";")
  const maxAge = directives.get("max-age")
  if (maxAge === undefined || !isWholeNumber(maxAge)) return item(LEVEL_WARN, "Strict-Transport-Security has no valid max-age", "max-age is required, and browsers ignore the header without it.")
  const seconds = Number(maxAge)
  if (seconds === 0) return item(LEVEL_WARN, "Strict-Transport-Security max-age is 0", "A max-age of 0 tells browsers to forget the host, which switches HSTS off.")
  const extras = [directives.has("includesubdomains") ? "includeSubDomains" : "", directives.has("preload") ? "preload" : ""].filter(Boolean)
  const extraText = extras.length > 0 ? ` Also set: ${extras.join(", ")}.` : ""
  if (seconds < YEAR_SECONDS) return item(LEVEL_WARN, "Strict-Transport-Security max-age is short", `max-age is ${secondsText(seconds)}. One year (${YEAR_SECONDS}) is the usual target, and the browser preload list asks for at least that.${extraText}`)
  return item(LEVEL_GOOD, "Strict-Transport-Security", `Browsers use https only for ${secondsText(seconds)}.${extraText}`)
}

const SCRIPT_RULES = ["script-src", "default-src"]

const parsePolicy = (values) => {
  const directives = new Map()
  for (const value of values) {
    for (const part of splitOutsideQuotes(value, ";")) {
      const [name, ...sources] = part.split(/\s+/)
      const key = name.toLowerCase()
      if (!directives.has(key)) directives.set(key, sources.map((source) => source.toLowerCase()))
    }
  }
  return directives
}

function cspCheck(headers) {
  const enforced = valuesOf(headers, "content-security-policy")
  const reportOnly = valuesOf(headers, "content-security-policy-report-only")
  if (enforced.length === 0 && reportOnly.length > 0) return item(LEVEL_WARN, "Content-Security-Policy is report-only", "Content-Security-Policy-Report-Only only reports violations. Nothing is blocked until the same policy is sent as Content-Security-Policy.")
  if (enforced.length === 0) return item(LEVEL_MISSING, "Content-Security-Policy", "Without it, the browser does not limit where scripts and other resources load from. A policy is the main way to limit the damage of a cross-site scripting bug.")
  const policy = parsePolicy(enforced)
  const scriptRule = SCRIPT_RULES.find((name) => policy.has(name))
  if (!scriptRule) return item(LEVEL_WARN, "Content-Security-Policy does not restrict scripts", "There is no script-src or default-src directive, so scripts can load from anywhere.")
  const sources = policy.get(scriptRule)
  const guarded = sources.includes("'strict-dynamic'") || sources.some((source) => source.startsWith("'nonce-") || source.startsWith("'sha"))
  const problems = []
  if (sources.includes("'unsafe-inline'") && !guarded) problems.push("'unsafe-inline' lets any inline script run")
  if (sources.includes("'unsafe-eval'")) problems.push("'unsafe-eval' lets strings run as code")
  if (sources.some((source) => source === "*" || source === "http:" || source === "https:" || source === "data:")) problems.push("a wildcard or scheme-only source lets scripts load from almost anywhere")
  if (problems.length > 0) return item(LEVEL_WARN, `Content-Security-Policy ${scriptRule} is loose`, `${problems.join("; ")}.`)
  return item(LEVEL_GOOD, "Content-Security-Policy", `${scriptRule} restricts where scripts load from.`)
}

function nosniffCheck(headers) {
  const value = firstValue(headers, "x-content-type-options")
  if (value === undefined) return item(LEVEL_MISSING, "X-Content-Type-Options", "Without nosniff, a browser may treat a response as a script or stylesheet even when Content-Type says otherwise.")
  const first = value.split(",")[0].trim().toLowerCase()
  if (first !== "nosniff") return item(LEVEL_WARN, "X-Content-Type-Options is not nosniff", `The only value browsers act on is nosniff. This one is "${value}".`)
  return item(LEVEL_GOOD, "X-Content-Type-Options", "nosniff stops browsers from guessing a different content type.")
}

function frameCheck(headers) {
  const policy = parsePolicy(valuesOf(headers, "content-security-policy"))
  const ancestors = policy.get("frame-ancestors")
  const frameOptions = firstValue(headers, "x-frame-options")
  if (ancestors) {
    if (ancestors.includes("*")) return item(LEVEL_WARN, "Frame protection is open", "CSP frame-ancestors contains *, so any site can put this page in a frame.")
    return item(LEVEL_GOOD, "Frame protection", `CSP frame-ancestors limits who may frame this page: ${ancestors.join(" ") || "no one"}.`)
  }
  if (frameOptions === undefined) return item(LEVEL_MISSING, "Frame protection", "Neither X-Frame-Options nor CSP frame-ancestors is set, so another site can frame this page and trick users into clicking it (clickjacking).")
  const normal = frameOptions.trim().toLowerCase()
  if (normal === "deny" || normal === "sameorigin") return item(LEVEL_GOOD, "Frame protection", `X-Frame-Options: ${frameOptions.trim().toUpperCase()}. CSP frame-ancestors is the newer way and wins when both are set.`)
  if (normal.startsWith("allow-from")) return item(LEVEL_WARN, "X-Frame-Options ALLOW-FROM is obsolete", "Current browsers ignore ALLOW-FROM, so the page is not protected. Use CSP frame-ancestors.")
  return item(LEVEL_WARN, "X-Frame-Options value is not valid", `Only DENY and SAMEORIGIN are valid. This one is "${frameOptions}".`)
}

const REFERRER_POLICIES = new Set(["no-referrer", "no-referrer-when-downgrade", "origin", "origin-when-cross-origin", "same-origin", "strict-origin", "strict-origin-when-cross-origin", "unsafe-url"])

function referrerCheck(headers) {
  const value = firstValue(headers, "referrer-policy")
  if (value === undefined) return item(LEVEL_MISSING, "Referrer-Policy", "Browsers apply their default, which is strict-origin-when-cross-origin in the current standard. Older browsers used a looser default, so set it yourself.")
  const tokens = splitOutsideQuotes(value, ",").map((token) => token.toLowerCase())
  const known = tokens.filter((token) => REFERRER_POLICIES.has(token))
  if (known.length === 0) return item(LEVEL_WARN, "Referrer-Policy value is not valid", `"${value}" is not a policy browsers know, so the default applies.`)
  const effective = known[known.length - 1]
  if (effective === "unsafe-url") return item(LEVEL_WARN, "Referrer-Policy is unsafe-url", "unsafe-url sends the full URL, including the query string, to every site you link to.")
  return item(LEVEL_GOOD, "Referrer-Policy", `Effective policy: ${effective}.`)
}

function permissionsCheck(headers) {
  if (hasHeader(headers, "permissions-policy")) return item(LEVEL_GOOD, "Permissions-Policy", "The page limits which browser features it and its frames may use.")
  if (hasHeader(headers, "feature-policy")) return item(LEVEL_WARN, "Feature-Policy is the old name", "Feature-Policy was renamed Permissions-Policy, which uses a different syntax.")
  return item(LEVEL_MISSING, "Permissions-Policy", "Without it, the page and any frame on it can ask for camera, microphone, geolocation and other features unless the browser blocks them by default.")
}

const LEAKY_NAMES = ["x-powered-by", "x-aspnet-version", "x-aspnetmvc-version"]

function leakChecks(headers) {
  const results = []
  const server = firstValue(headers, "server")
  if (server !== undefined && VERSION_HINT.test(server)) results.push(item(LEVEL_WARN, "Server header shows a version", `"${server}" tells attackers which release to look up known bugs for. Send the product name only, or drop the header.`))
  for (const name of LEAKY_NAMES) {
    const value = firstValue(headers, name)
    if (value !== undefined) results.push(item(LEVEL_WARN, `${headers.find((header) => header.name.toLowerCase() === name).name} reveals your stack`, `"${value}" names the framework or its version. Remove the header.`))
  }
  return results
}

export const securityChecks = (headers) => [hstsCheck, cspCheck, nosniffCheck, frameCheck, referrerCheck, permissionsCheck].map((check) => check(headers)).concat(leakChecks(headers))

const DATE_SHAPE = /^[A-Za-z]{3,9},?\s.*\d{1,2}:\d{2}:\d{2}/

const httpDate = (text) => {
  const trimmed = text.trim()
  if (!DATE_SHAPE.test(trimmed)) return null
  const time = Date.parse(/(GMT|UTC)$/i.test(trimmed) ? trimmed : `${trimmed} GMT`)
  return Number.isNaN(time) ? null : time
}

const isoSeconds = (time) => new Date(time).toISOString().replace(".000Z", "Z")

function freshnessItems(headers, directives) {
  if (directives.has("no-store")) return [item(LEVEL_INFO, "Not stored", "no-store tells caches not to keep any copy of this response.")]
  const results = []
  const maxAge = directives.get("max-age")
  const shared = directives.get("s-maxage")
  if (shared !== undefined) results.push(isWholeNumber(shared) ? item(LEVEL_INFO, "Shared caches", `s-maxage keeps it fresh for ${secondsText(Number(shared))} in shared caches such as a CDN, and replaces max-age there.`) : item(LEVEL_WARN, "s-maxage is not a number", "A bad s-maxage value makes caches treat the response as stale."))
  if (maxAge !== undefined) results.push(isWholeNumber(maxAge) ? item(LEVEL_INFO, "Fresh for", `${secondsText(Number(maxAge))}. During that time a cache may reuse it without asking the server.`) : item(LEVEL_WARN, "max-age is not a number", `"${maxAge}" is not a whole number of seconds, so caches treat the response as stale.`))
  if (directives.has("no-cache")) results.push(item(LEVEL_INFO, "Revalidate every time", "no-cache lets a cache keep the response, but it must check with the server before each reuse."))
  if (maxAge !== undefined || shared !== undefined || directives.has("no-cache")) return results
  const expires = firstValue(headers, "expires")
  if (expires !== undefined) {
    const expiry = httpDate(expires)
    const date = firstValue(headers, "date")
    const issued = date === undefined ? null : httpDate(date)
    if (expiry === null) return [item(LEVEL_WARN, "Expires is not a valid date", `"${expires}" is not a date, so caches treat the response as already expired. 0 is the usual way to say that.`)]
    const lifetime = issued === null ? "" : expiry > issued ? ` That is ${durationText(Math.floor((expiry - issued) / SECOND_MS))} after the Date header.` : " That is not after the Date header, so it is already stale."
    return [item(LEVEL_INFO, "Expires", `Fresh until ${isoSeconds(expiry)}.${lifetime}`)]
  }
  if (hasHeader(headers, "last-modified")) return [item(LEVEL_INFO, "No explicit freshness", "There is no max-age or Expires, so caches may guess a lifetime from Last-Modified (often a tenth of the time since the change).")]
  return [item(LEVEL_INFO, "No caching headers", "Nothing says how long the response stays fresh. Send Cache-Control to make the rule explicit.")]
}

function storageItems(directives) {
  const results = []
  if (directives.has("private")) results.push(item(LEVEL_INFO, "Browser only", "private: only the user's own browser may keep it, not shared caches or CDNs."))
  if (directives.has("public")) results.push(item(LEVEL_INFO, "Any cache", "public: shared caches may keep it even where they normally would not, for example when the request had an Authorization header."))
  if (directives.has("immutable")) results.push(item(LEVEL_INFO, "Immutable", "immutable tells browsers the file will not change while fresh, so they skip revalidation on reload."))
  if (directives.has("must-revalidate")) results.push(item(LEVEL_INFO, "Must revalidate", "Once stale, a cache must check with the server and may not serve the old copy."))
  const stale = directives.get("stale-while-revalidate")
  if (stale !== undefined && isWholeNumber(stale)) results.push(item(LEVEL_INFO, "Stale while revalidate", `A stale copy may be served for up to ${secondsText(Number(stale))} while a fresh one is fetched in the background.`))
  const onError = directives.get("stale-if-error")
  if (onError !== undefined && isWholeNumber(onError)) results.push(item(LEVEL_INFO, "Stale if error", `A stale copy may be served for up to ${secondsText(Number(onError))} when the server errors.`))
  return results
}

function validatorItem(headers) {
  const etag = firstValue(headers, "etag")
  const modified = firstValue(headers, "last-modified")
  if (etag === undefined && modified === undefined) return item(LEVEL_INFO, "No validators", "Without an ETag or Last-Modified, a stale copy cannot be checked cheaply. The client has to download the whole response again.")
  const names = [etag === undefined ? "" : `ETag${etag.startsWith("W/") ? " (weak)" : ""}`, modified === undefined ? "" : "Last-Modified"].filter(Boolean)
  return item(LEVEL_GOOD, "Validators", `${names.join(" and ")} let a client ask if the response changed. If not, the server answers 304 with no body.`)
}

function varyItem(headers) {
  const names = valuesOf(headers, "vary").flatMap((value) => splitOutsideQuotes(value, ","))
  if (names.length === 0) return null
  if (names.includes("*")) return item(LEVEL_WARN, "Vary: *", "A cache can never match a later request to this response, so it cannot reuse it.")
  return item(LEVEL_INFO, "Vary", `Caches keep one copy for each combination of: ${names.join(", ")}.`)
}

export function cachingSummary(headers) {
  const directives = parseDirectives(valuesOf(headers, "cache-control"))
  const age = firstValue(headers, "age")
  const ageItem = age !== undefined && isWholeNumber(age.trim()) ? [item(LEVEL_INFO, "Age", `A shared cache has held this response for ${secondsText(Number(age.trim()))}.`)] : []
  return [...freshnessItems(headers, directives), ...storageItems(directives), validatorItem(headers), varyItem(headers), ...ageItem].filter(Boolean)
}

const hasOriginVary = (headers) => valuesOf(headers, "vary").flatMap((value) => splitOutsideQuotes(value, ",")).some((name) => name === "*" || name.toLowerCase() === "origin")

const isSerializedOrigin = (value) => {
  try {
    const url = new URL(value)
    return (url.protocol === "https:" || url.protocol === "http:") && url.origin === value
  } catch {
    return false
  }
}

function originCheck(headers, origins) {
  if (origins.length > 1 || origins[0].includes(",")) return item(LEVEL_WARN, "Access-Control-Allow-Origin lists several origins", "The header takes one origin, *, or null. A list makes browsers block the response. Send the matching origin from the request instead.")
  const [origin] = origins
  if (origin === "*") return item(LEVEL_INFO, "Access-Control-Allow-Origin: *", "Any origin may read this response, as long as the request carries no credentials.")
  if (origin === "null") return item(LEVEL_WARN, "Access-Control-Allow-Origin: null", "Sandboxed frames, file pages and data: documents all have the origin null, and any site can create one, so this allows anyone.")
  if (!isSerializedOrigin(origin)) return item(LEVEL_WARN, "Access-Control-Allow-Origin is not an origin", `"${origin}" must be scheme://host with an optional port, with no path and no trailing slash.`)
  if (!hasOriginVary(headers)) return item(LEVEL_WARN, "Missing Vary: Origin", `Only ${origin} is allowed. Without Vary: Origin, a cache can hand this answer to a different origin that then fails.`)
  return item(LEVEL_GOOD, `Access-Control-Allow-Origin: ${origin}`, "One origin may read this response, and Vary: Origin keeps caches apart.")
}

function credentialsCheck(origins, credentials) {
  if (credentials === undefined) return null
  if (credentials !== "true") return item(LEVEL_WARN, "Access-Control-Allow-Credentials is not true", `Only the exact lowercase value true counts. "${credentials}" is ignored, so credentialed requests fail.`)
  if (origins.length > 0 && origins[0].trim() === "*") return item(LEVEL_WARN, "Invalid: * with credentials", "Access-Control-Allow-Origin: * cannot be combined with Allow-Credentials: true. Browsers block credentialed requests to it. Send the exact origin and Vary: Origin.")
  return item(LEVEL_INFO, "Credentials allowed", "Cookies and Authorization headers may be sent, and the page may read the answer.")
}

function wildcardCheck(headers, credentials) {
  if (credentials !== "true") return null
  const names = ["access-control-allow-methods", "access-control-allow-headers", "access-control-expose-headers"].filter((name) => valuesOf(headers, name).some((value) => splitOutsideQuotes(value, ",").includes("*")))
  if (names.length === 0) return null
  return item(LEVEL_WARN, "* is literal with credentials", `In ${names.join(", ")} the * is a plain name, not a wildcard, when credentials are included. List the methods or headers.`)
}

function preflightItems(headers) {
  const results = []
  const methods = firstValue(headers, "access-control-allow-methods")
  const allowed = firstValue(headers, "access-control-allow-headers")
  const exposed = firstValue(headers, "access-control-expose-headers")
  const maxAge = firstValue(headers, "access-control-max-age")
  if (methods !== undefined) results.push(item(LEVEL_INFO, "Allowed methods", methods))
  if (allowed !== undefined) results.push(item(LEVEL_INFO, "Allowed request headers", allowed))
  if (exposed !== undefined) results.push(item(LEVEL_INFO, "Readable response headers", exposed))
  if (maxAge !== undefined) results.push(isWholeNumber(maxAge.trim()) ? item(LEVEL_INFO, "Preflight cache", `${secondsText(Number(maxAge.trim()))}, if the browser allows it. Chromium caps it at 2 hours and Firefox at 24 hours. The default is 5 seconds.`) : item(LEVEL_WARN, "Access-Control-Max-Age is not a number", `"${maxAge}" must be a whole number of seconds.`))
  return results
}

export function corsSummary(headers) {
  const origins = valuesOf(headers, "access-control-allow-origin")
  const credentials = firstValue(headers, "access-control-allow-credentials")
  const others = preflightItems(headers)
  if (origins.length === 0 && credentials === undefined && others.length === 0) return [item(LEVEL_INFO, "No CORS headers", "A page on another origin cannot read this response with fetch or XMLHttpRequest. Same-origin pages, curl and servers are not affected.")]
  const results = []
  if (origins.length > 0) results.push(originCheck(headers, origins))
  else results.push(item(LEVEL_WARN, "No Access-Control-Allow-Origin", "Other Access-Control-* headers are set, but without Allow-Origin browsers still block the response."))
  results.push(credentialsCheck(origins, credentials), wildcardCheck(headers, credentials), ...others)
  return results.filter(Boolean)
}
