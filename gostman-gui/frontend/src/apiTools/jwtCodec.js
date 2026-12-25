import { base64ToBytes } from "../lib/base64"
import { KILOBYTE } from "../lib/byteUnits"
import { isPlainObject } from "../lib/dataUtils"

export const MAX_TOKEN_CHARS = 102400

export const STATUS_EMPTY = "empty"
export const STATUS_ERROR = "error"
export const STATUS_JWS = "jws"
export const STATUS_JWE = "jwe"

const BASE64URL = /^[A-Za-z0-9_-]*$/

export function cleanToken(input) {
  const text = String(input ?? "").trim().replace(/^authorization\s*:\s*/i, "").replace(/^bearer\s+/i, "")
  const unquoted = text.length >= 2 && text[0] === text[text.length - 1] && (text[0] === '"' || text[0] === "'") ? text.slice(1, -1) : text
  return unquoted.replace(/\s+/g, "")
}

export function decodeBase64Url(segment) {
  const normal = segment.replace(/=+$/, "").replaceAll("+", "-").replaceAll("/", "_")
  if (!BASE64URL.test(normal) || normal.length % 4 === 1) throw new Error("not valid base64url")
  const standard = normal.replaceAll("-", "+").replaceAll("_", "/")
  return { bytes: base64ToBytes(standard + "=".repeat((4 - (standard.length % 4)) % 4)), strict: normal === segment }
}

const decodeJson = (segment, label) => {
  let decoded
  try {
    decoded = decodeBase64Url(segment)
  } catch {
    throw new Error(`The ${label} is not valid base64url. A JWT part may only use letters, digits, - and _.`)
  }
  let text
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(decoded.bytes)
  } catch {
    throw new Error(`The ${label} is not valid UTF-8 text.`)
  }
  return { text, strict: decoded.strict }
}

const prettyJson = (text) => {
  try {
    const value = JSON.parse(text)
    return { value, pretty: JSON.stringify(value, null, 2) }
  } catch {
    return null
  }
}

const failure = (error) => ({ status: STATUS_ERROR, error })

export function parseToken(input) {
  const token = cleanToken(input)
  if (token === "") return { status: STATUS_EMPTY }
  if (token.length > MAX_TOKEN_CHARS) return failure(`That token is over ${MAX_TOKEN_CHARS / KILOBYTE} KB, which is too big for a JWT.`)
  const parts = token.split(".")
  if (parts.length !== 3 && parts.length !== 5) return failure(`A JWT has 3 parts separated by dots (signed) or 5 (encrypted). This one has ${parts.length}.`)
  try {
    const header = decodeJson(parts[0], "header (first part)")
    const parsedHeader = prettyJson(header.text)
    if (!parsedHeader || !isPlainObject(parsedHeader.value)) return failure("The header (first part) is not a JSON object.")
    const notes = header.strict ? [] : ["The header uses standard base64 characters or padding instead of strict base64url."]
    if (parts.length === 5) return { status: STATUS_JWE, token, header: parsedHeader.value, headerText: parsedHeader.pretty, notes }
    const payload = decodeJson(parts[1], "payload (second part)")
    if (!payload.strict) notes.push("The payload uses standard base64 characters or padding instead of strict base64url.")
    const parsedPayload = prettyJson(payload.text)
    let signature = { bytes: new Uint8Array(0) }
    try {
      signature = decodeBase64Url(parts[2])
    } catch {
      notes.push("The signature (third part) is not valid base64url, so it cannot match any key.")
    }
    return {
      status: STATUS_JWS,
      token,
      parts,
      signingInput: `${parts[0]}.${parts[1]}`,
      header: parsedHeader.value,
      headerText: parsedHeader.pretty,
      claims: parsedPayload && isPlainObject(parsedPayload.value) ? parsedPayload.value : null,
      payloadText: parsedPayload ? parsedPayload.pretty : payload.text,
      payloadIsJson: parsedPayload !== null,
      signature: signature.bytes,
      notes,
    }
  } catch (error) {
    return failure(error.message)
  }
}
