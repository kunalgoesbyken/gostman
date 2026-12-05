export const MAX_COOKIE_CHARS = 262144
export const MAX_COOKIE_COUNT = 200

export const SOURCE_SET_COOKIE = "set-cookie"
export const SOURCE_COOKIE = "cookie"

export const LEVEL_REJECT = "reject"
export const LEVEL_WARN = "warn"
export const LEVEL_INFO = "info"

const MAX_PAIR_BYTES = 4096
const MAX_ATTRIBUTE_BYTES = 1024
const CAP_SECONDS = 400 * 86400
const TOKEN = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/
const VALUE_OCTET = /^[\x21\x23-\x2B\x2D-\x3A\x3C-\x5B\x5D-\x7E]*$/
const CONTROL = /[\x00-\x08\x0A-\x1F\x7F]/
const KNOWN = new Set(["expires", "max-age", "domain", "path", "secure", "httponly", "samesite", "partitioned"])
const PREFIX = /^(set-cookie|cookie)\s*:/i
const encoder = new TextEncoder()

const byteLength = (text) => encoder.encode(text).length

const safeDecode = (value) => {
  try {
    return decodeURIComponent(value)
  } catch {
    return null
  }
}

export const looksLikeJwt = (value) => {
  const parts = value.split(".")
  return parts.length === 3 && parts[0].startsWith("eyJ") && parts.slice(0, 2).every((part) => /^[A-Za-z0-9_-]+$/.test(part)) && /^[A-Za-z0-9_-]*$/.test(parts[2])
}

const cookieDate = (text) => {
  const normal = text.trim().replace(/(\d{1,2})-([A-Za-z]{3})-(\d{2,4})/, "$1 $2 $3")
  if (!/\d{1,2}:\d{2}:\d{2}/.test(normal) || !/[A-Za-z]{3}/.test(normal)) return null
  const time = Date.parse(/(GMT|UTC)$/i.test(normal) ? normal : `${normal} GMT`)
  return Number.isNaN(time) ? null : time
}

const problem = (level, text) => ({ level, text })

const startOfLine = (line) => {
  const match = PREFIX.exec(line)
  if (match) return { source: match[1].toLowerCase() === "cookie" ? SOURCE_COOKIE : SOURCE_SET_COOKIE, body: line.slice(match[0].length).trim(), explicit: true }
  return { source: null, body: line, explicit: false }
}

const hasKnownAttribute = (body) => body.split(";").slice(1).some((part) => KNOWN.has(part.split("=")[0].trim().toLowerCase()))

const guessedSource = (body) => (body.includes(";") && !hasKnownAttribute(body) ? SOURCE_COOKIE : SOURCE_SET_COOKIE)

const splitPair = (text) => {
  const equals = text.indexOf("=")
  if (equals < 0) return { name: "", value: text.trim(), unnamed: true }
  return { name: text.slice(0, equals).trim(), value: text.slice(equals + 1).trim(), unnamed: false }
}

const valueProblems = (name, value, unnamed) => {
  const found = []
  if (unnamed || name === "") found.push(problem(LEVEL_WARN, "The cookie has no name. RFC 6265bis allows this, but many servers and libraries cannot read such a cookie."))
  if (name !== "" && !TOKEN.test(name)) found.push(problem(LEVEL_WARN, "The name has characters a cookie name may not contain (spaces, quotes, brackets, parentheses, commas, semicolons, slashes or non-ASCII). Cookie names are HTTP tokens."))
  if (CONTROL.test(name) || CONTROL.test(value)) found.push(problem(LEVEL_REJECT, "A control character in the name or value makes browsers ignore the whole cookie."))
  else if (!VALUE_OCTET.test(value.startsWith('"') && value.endsWith('"') && value.length >= 2 ? value.slice(1, -1) : value)) found.push(problem(LEVEL_WARN, "The value has characters RFC 6265bis does not allow (a space, comma, backslash, double quote or non-ASCII). Browsers often accept them, but percent-encode the value to be safe."))
  return found
}

const emptyAttributes = () => ({ expires: null, maxAge: null, domain: null, path: null, secure: false, httpOnly: false, sameSite: null, partitioned: false, other: [], duplicated: [] })

const readAttribute = (attributes, found, name, value) => {
  const lowered = name.toLowerCase()
  if (byteLength(value) > MAX_ATTRIBUTE_BYTES) {
    found.push(problem(LEVEL_WARN, `${name} is longer than ${MAX_ATTRIBUTE_BYTES} bytes, so browsers ignore that attribute.`))
    return
  }
  const seen = (key) => {
    if (attributes[key] !== null && attributes[key] !== false) attributes.duplicated.push(name)
  }
  if (lowered === "expires") {
    seen("expires")
    const time = cookieDate(value)
    if (time === null) found.push(problem(LEVEL_WARN, `Expires "${value}" is not a date browsers can read, so it is ignored and the cookie is a session cookie unless Max-Age is set.`))
    else attributes.expires = time
  } else if (lowered === "max-age") {
    seen("maxAge")
    if (!/^-?\d+$/.test(value)) found.push(problem(LEVEL_WARN, `Max-Age "${value}" must be a whole number of seconds, so browsers ignore it.`))
    else attributes.maxAge = Number(value)
  } else if (lowered === "domain") {
    seen("domain")
    const domain = value.replace(/^\./, "").toLowerCase()
    if (domain !== "") attributes.domain = domain
  } else if (lowered === "path") {
    seen("path")
    if (value.startsWith("/")) attributes.path = value
    else {
      attributes.path = null
      found.push(problem(LEVEL_INFO, "Path does not start with /, so browsers ignore it and use the directory of the URL that set the cookie."))
    }
  } else if (lowered === "samesite") {
    seen("sameSite")
    attributes.sameSite = value
  } else if (lowered === "secure") attributes.secure = true
  else if (lowered === "httponly") attributes.httpOnly = true
  else if (lowered === "partitioned") attributes.partitioned = true
  else attributes.other.push({ name, value })
}

const SAME_SITE_VALUES = new Set(["strict", "lax", "none"])

export const SAME_SITE_DEFAULT = "Not set. Chrome, Edge and Opera treat it as Lax, and also send it on a top-level cross-site POST for the first 2 minutes. Firefox and Safari do not apply Lax by default."

export const sameSiteOf = (raw) => {
  if (raw === null) return { value: "", note: SAME_SITE_DEFAULT }
  const value = raw.toLowerCase()
  if (SAME_SITE_VALUES.has(value)) return { value, note: "" }
  return { value: "", note: `"${raw}" is not Strict, Lax or None. RFC 6265bis treats it like a missing SameSite, so the browser default applies.` }
}

const prefixProblems = (name, attributes) => {
  const lowered = name.toLowerCase()
  const found = []
  const hostRules = () => {
    if (!attributes.secure) found.push(problem(LEVEL_REJECT, "The __Host- prefix needs Secure."))
    if (attributes.path !== "/") found.push(problem(LEVEL_REJECT, "The __Host- prefix needs Path=/."))
    if (attributes.domain !== null) found.push(problem(LEVEL_REJECT, "The __Host- prefix does not allow a Domain attribute."))
  }
  if (lowered.startsWith("__secure-") && !attributes.secure) found.push(problem(LEVEL_REJECT, "The __Secure- prefix needs Secure."))
  if (lowered.startsWith("__host-http-")) {
    hostRules()
    if (!attributes.httpOnly) found.push(problem(LEVEL_REJECT, "The __Host-Http- prefix also needs HttpOnly."))
  } else if (lowered.startsWith("__host-")) hostRules()
  else if (lowered.startsWith("__http-")) {
    if (!attributes.secure) found.push(problem(LEVEL_REJECT, "The __Http- prefix needs Secure."))
    if (!attributes.httpOnly) found.push(problem(LEVEL_REJECT, "The __Http- prefix needs HttpOnly."))
  }
  return found
}

const attributeProblems = (attributes) => {
  const found = []
  const sameSite = attributes.sameSite === null ? "" : attributes.sameSite.toLowerCase()
  if (sameSite === "none" && !attributes.secure) found.push(problem(LEVEL_REJECT, "SameSite=None without Secure is rejected by Chrome, Edge and Firefox 131 and later."))
  if (attributes.partitioned && !attributes.secure) found.push(problem(LEVEL_REJECT, "Partitioned cookies must also set Secure, so browsers reject this one."))
  if (attributes.partitioned && sameSite !== "none") found.push(problem(LEVEL_INFO, "Partitioned only has an effect on cookies sent in a third-party context, which also need SameSite=None."))
  if (attributes.duplicated.length > 0) found.push(problem(LEVEL_INFO, `${[...new Set(attributes.duplicated)].join(", ")} appears more than once. The last one is used.`))
  return found
}

const expiryOf = (attributes) => {
  if (attributes.maxAge !== null) {
    const ignored = attributes.expires === null ? "" : " Max-Age wins over Expires, so Expires is ignored."
    if (attributes.maxAge <= 0) return { kind: "deleted", seconds: 0, text: `Deleted at once: Max-Age=${attributes.maxAge} means the cookie has already expired.${ignored}` }
    const capped = Math.min(attributes.maxAge, CAP_SECONDS)
    const capText = capped < attributes.maxAge ? " RFC 6265bis says to cap the lifetime at 400 days." : ""
    return { kind: "max-age", seconds: capped, text: `${capped} seconds after the browser receives it.${capText}${ignored}` }
  }
  if (attributes.expires !== null) {
    const iso = new Date(attributes.expires).toISOString().replace(".000Z", "Z")
    return { kind: "expires", time: attributes.expires, text: `${iso}.` }
  }
  return { kind: "session", text: "Session cookie: removed when the browser session ends. Many browsers restore it when they restore tabs." }
}

function parseSetCookie(body) {
  const semicolon = body.indexOf(";")
  const pairText = semicolon < 0 ? body : body.slice(0, semicolon)
  const { name, value, unnamed } = splitPair(pairText)
  const size = byteLength(name) + byteLength(value)
  const attributes = emptyAttributes()
  const found = []
  if (size > MAX_PAIR_BYTES) found.push(problem(LEVEL_REJECT, `Name and value together are ${size} bytes. Over ${MAX_PAIR_BYTES} bytes, browsers ignore the whole Set-Cookie.`))
  else if (semicolon >= 0) {
    for (const part of body.slice(semicolon + 1).split(";")) {
      const attribute = part.trim()
      if (attribute === "") continue
      const equals = attribute.indexOf("=")
      readAttribute(attributes, found, (equals < 0 ? attribute : attribute.slice(0, equals)).trim(), equals < 0 ? "" : attribute.slice(equals + 1).trim())
    }
  }
  const decoded = safeDecode(value)
  return {
    source: SOURCE_SET_COOKIE,
    name,
    value,
    decoded: decoded !== null && decoded !== value ? decoded : null,
    size,
    ...attributes,
    sameSite: sameSiteOf(attributes.sameSite),
    sameSiteRaw: attributes.sameSite,
    expiry: expiryOf(attributes),
    problems: size > MAX_PAIR_BYTES ? found : [...valueProblems(name, value, unnamed), ...found, ...prefixProblems(name, attributes), ...attributeProblems(attributes)],
    jwt: looksLikeJwt(value) || (decoded !== null && looksLikeJwt(decoded)),
  }
}

const parseCookieHeader = (body) => body.split(";").map((part) => part.trim()).filter(Boolean).map((part) => {
  const { name, value, unnamed } = splitPair(part)
  const decoded = safeDecode(value)
  const size = byteLength(name) + byteLength(value)
  const found = valueProblems(name, value, unnamed)
  if (size > MAX_PAIR_BYTES) found.push(problem(LEVEL_REJECT, `Name and value together are ${size} bytes, over the ${MAX_PAIR_BYTES} byte limit browsers store.`))
  return { source: SOURCE_COOKIE, name, value, decoded: decoded !== null && decoded !== value ? decoded : null, size, problems: found, jwt: looksLikeJwt(value) || (decoded !== null && looksLikeJwt(decoded)) }
})

export function parseCookies(text) {
  const source = String(text ?? "")
  if (source.length > MAX_COOKIE_CHARS) return { cookies: [], notes: [], error: `That paste is over ${MAX_COOKIE_CHARS / 1024} KB. Paste only the cookie lines.` }
  const cookies = []
  const notes = []
  for (const raw of source.split(/\r\n|\r|\n/)) {
    const line = raw.trim()
    if (line === "") continue
    const start = startOfLine(line)
    if (start.body === "") continue
    const kind = start.source || guessedSource(start.body)
    if (!start.explicit && kind === SOURCE_COOKIE) notes.push("A line without a prefix and without cookie attributes was read as a request Cookie header.")
    const parsed = kind === SOURCE_COOKIE ? parseCookieHeader(start.body) : [parseSetCookie(start.body)]
    for (const cookie of parsed) {
      if (cookies.length >= MAX_COOKIE_COUNT) return { cookies, notes: [...new Set(notes), `Stopped after ${MAX_COOKIE_COUNT} cookies.`], error: "" }
      cookies.push(cookie)
    }
  }
  return { cookies, notes: [...new Set(notes)], error: "" }
}

export const cookieLines = (headers) => headers.filter((header) => ["set-cookie", "cookie"].includes(header.name.toLowerCase())).map((header) => `${header.name}: ${header.value}`).join("\n")
