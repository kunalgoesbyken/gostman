import { SECOND_MS } from "../lib/time"

const CLAIM_NOTES = new Map([
  ["iss", "Issuer: who created and signed the token."],
  ["sub", "Subject: who the token is about, usually a user ID."],
  ["aud", "Audience: who the token is for. A service must reject a token that does not name it."],
  ["exp", "Expiration time: the token must not be accepted at or after this time."],
  ["nbf", "Not before: the token must not be accepted before this time."],
  ["iat", "Issued at: when the token was created."],
  ["jti", "JWT ID: a unique ID for this token, which lets a server spot a replay."],
  ["scope", "Permissions granted, as a space-separated string (OAuth 2.0)."],
  ["scp", "Scopes, used by some providers (for example Microsoft) as a string or an array."],
  ["azp", "Authorized party: the client the token was issued to (OpenID Connect)."],
  ["client_id", "The OAuth client that asked for the token (RFC 9068)."],
  ["email", "Email address of the user."],
  ["email_verified", "Whether the provider checked that the user owns the email address."],
  ["name", "Full name of the user."],
  ["given_name", "First name of the user."],
  ["family_name", "Last name of the user."],
  ["preferred_username", "Short name the user goes by."],
  ["roles", "Roles granted to the user. The exact meaning depends on the provider."],
  ["groups", "Groups the user belongs to. The exact meaning depends on the provider."],
  ["permissions", "Permissions granted to the user, used by some providers such as Auth0."],
  ["nonce", "Value that ties the token to the login request that asked for it (OpenID Connect)."],
  ["auth_time", "When the user last signed in (OpenID Connect)."],
  ["acr", "Authentication context class: how strongly the user signed in (OpenID Connect)."],
  ["amr", "Authentication methods used, such as pwd or mfa (OpenID Connect)."],
  ["sid", "Session ID at the provider (OpenID Connect)."],
  ["at_hash", "Hash of the access token that came with this ID token (OpenID Connect)."],
])

const HEADER_NOTES = new Map([
  ["alg", "Signature algorithm, for example HS256 or RS256. none means the token is not signed."],
  ["typ", "Token type, usually JWT."],
  ["kid", "Key ID: which key signed the token, so the verifier can pick it from a key set."],
  ["cty", "Content type of the payload. Used for nested tokens."],
  ["jku", "URL of a key set. Do not trust it to choose the key."],
  ["jwk", "A public key embedded in the token. Do not trust it to choose the key."],
  ["x5u", "URL of a certificate chain. Do not trust it to choose the key."],
  ["x5c", "Certificate chain embedded in the token."],
  ["x5t", "SHA-1 thumbprint of the signing certificate."],
  ["x5t#S256", "SHA-256 thumbprint of the signing certificate."],
  ["crit", "Header fields the verifier must understand, or reject the token."],
  ["enc", "Content encryption algorithm of an encrypted token (JWE)."],
  ["zip", "Compression applied before encryption."],
])

export const claimNote = (name) => CLAIM_NOTES.get(name) || ""

export const headerNote = (name) => HEADER_NOTES.get(name) || ""

export const TIME_CLAIMS = new Set(["exp", "nbf", "iat", "auth_time"])

const MS_LIMIT = 8.64e15
const MILLISECOND_HINT = 1e11
const LONG_LIFETIME_SECONDS = 365 * 86400

export const isNumericDate = (value) => typeof value === "number" && Number.isFinite(value) && Math.abs(value * SECOND_MS) <= MS_LIMIT

export function utcText(seconds) {
  const iso = new Date(seconds * SECOND_MS).toISOString()
  return iso.replace("T", " ").replace(/\.000Z$/, " UTC").replace(/Z$/, " UTC")
}

const UNIT_STEPS = [
  ["year", 365 * 86400],
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
  ["second", 1],
]

export function spanText(seconds) {
  const whole = Math.max(0, Math.round(seconds))
  const [unit, size] = UNIT_STEPS.find(([, length]) => whole >= length) || UNIT_STEPS[UNIT_STEPS.length - 1]
  const count = Math.floor(whole / size)
  return `${count} ${unit}${count === 1 ? "" : "s"}`
}

export function relativeText(claim, seconds, nowMs) {
  const delta = seconds - nowMs / 1000
  const future = delta > 0
  const span = spanText(Math.abs(delta))
  if (claim === "exp") return future ? `expires in ${span}` : `expired ${span} ago`
  if (claim === "nbf") return future ? `valid in ${span}` : `valid since ${span} ago`
  return future ? `in ${span}` : `${span} ago`
}

const warning = (level, text) => ({ level, text })

export const WARN = "warn"
export const DANGER = "danger"

function headerWarnings(header, signature) {
  const found = []
  if (header.alg === undefined) found.push(warning(DANGER, "The header has no alg, so the signature algorithm is unknown."))
  else if (typeof header.alg !== "string") found.push(warning(DANGER, "The header alg is not a string."))
  else if (header.alg.toLowerCase() === "none") found.push(warning(DANGER, "alg is none: the token is not signed, so anyone can create or change it. A server must reject it."))
  if (typeof header.alg === "string" && header.alg.toLowerCase() === "none" && signature.length > 0) found.push(warning(WARN, "alg is none but the token has a signature part."))
  if (typeof header.alg === "string" && header.alg.toLowerCase() !== "none" && signature.length === 0) found.push(warning(WARN, "The signature part is empty even though alg is not none."))
  for (const name of ["jku", "x5u", "jwk"]) {
    if (Object.hasOwn(header, name)) found.push(warning(WARN, `The header has ${name}. A token must not choose the key that verifies it (RFC 8725 section 3.10), so ignore it and use a key you already trust.`))
  }
  return found
}

function claimWarnings(claims) {
  const found = []
  if (!Object.hasOwn(claims, "exp")) found.push(warning(WARN, "There is no exp claim, so the token never expires on its own."))
  for (const name of TIME_CLAIMS) {
    if (!Object.hasOwn(claims, name)) continue
    const value = claims[name]
    if (!isNumericDate(value)) found.push(warning(WARN, `${name} must be a number of seconds since 1970 (a NumericDate). This value is not.`))
    else if (Math.abs(value) >= MILLISECOND_HINT) found.push(warning(WARN, `${name} is ${value}, which looks like milliseconds. JWT times are in seconds.`))
  }
  if (isNumericDate(claims.exp) && isNumericDate(claims.iat) && claims.exp - claims.iat > LONG_LIFETIME_SECONDS) found.push(warning(WARN, `The token lives for ${spanText(claims.exp - claims.iat)} (exp minus iat). Access tokens usually last minutes or hours.`))
  return found
}

function timeWarnings(claims, nowMs) {
  const found = []
  const now = nowMs / 1000
  if (isNumericDate(claims.exp) && now >= claims.exp) found.push(warning(DANGER, `The token expired ${spanText(now - claims.exp)} ago (${utcText(claims.exp)}).`))
  if (isNumericDate(claims.nbf) && now < claims.nbf) found.push(warning(DANGER, `The token is not valid yet. It starts in ${spanText(claims.nbf - now)} (${utcText(claims.nbf)}).`))
  return found
}

export function tokenWarnings(parsed, nowMs = null) {
  const found = [...headerWarnings(parsed.header, parsed.signature)]
  if (parsed.claims) {
    found.push(...claimWarnings(parsed.claims))
    if (nowMs !== null) found.push(...timeWarnings(parsed.claims, nowMs))
  } else {
    found.push(warning(WARN, "The payload is not a JSON object, so it is not a standard claims set."))
  }
  return found
}
