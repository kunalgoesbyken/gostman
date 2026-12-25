import { base64ToBytes } from "../lib/base64"
import { KILOBYTE } from "../lib/byteUnits"
import { isPlainObject } from "../lib/dataUtils"

export const MAX_KEY_CHARS = 262144
export const MAX_JWKS_KEYS = 100

export const RESULT_VALID = "valid"
export const RESULT_INVALID = "invalid"
export const RESULT_ERROR = "error"
export const RESULT_NONE = "none"

const HMAC = "HMAC"
const RSA_PKCS1 = "RSASSA-PKCS1-v1_5"
const RSA_PSS = "RSA-PSS"
const ECDSA = "ECDSA"
const ED25519 = "Ed25519"

const rsa = (name, bits) => ({ family: name, hash: `SHA-${bits}`, saltLength: bits / 8, kty: "RSA", needs: "an RSA public key" })
const ec = (bits, curve, size) => ({ family: ECDSA, hash: `SHA-${bits}`, curve, size, kty: "EC", needs: `an EC public key on the ${curve} curve` })
const mac = (bits) => ({ family: HMAC, hash: `SHA-${bits}` })

const ALGORITHMS = new Map([
  ["HS256", mac(256)],
  ["HS384", mac(384)],
  ["HS512", mac(512)],
  ["RS256", rsa(RSA_PKCS1, 256)],
  ["RS384", rsa(RSA_PKCS1, 384)],
  ["RS512", rsa(RSA_PKCS1, 512)],
  ["PS256", rsa(RSA_PSS, 256)],
  ["PS384", rsa(RSA_PSS, 384)],
  ["PS512", rsa(RSA_PSS, 512)],
  ["ES256", ec(256, "P-256", 32)],
  ["ES384", ec(384, "P-384", 48)],
  ["ES512", ec(512, "P-521", 66)],
  ["EdDSA", { family: ED25519, kty: "OKP", curve: "Ed25519", needs: "an Ed25519 public key" }],
])

export const SUPPORTED_ALGORITHMS = [...ALGORITHMS.keys()]

export const usesSecret = (alg) => ALGORITHMS.get(alg)?.family === HMAC

export const isSupported = (alg) => typeof alg === "string" && ALGORITHMS.has(alg)

const encoder = new TextEncoder()

class KeyProblem extends Error {}

const outcome = (status, message) => ({ status, message })

const fromBase64 = (text) => {
  const standard = text.trim().replace(/=+$/, "").replaceAll("-", "+").replaceAll("_", "/")
  if (standard === "" || !/^[A-Za-z0-9+/]+$/.test(standard) || standard.length % 4 === 1) throw new KeyProblem("The secret is not valid base64.")
  return base64ToBytes(standard + "=".repeat((4 - (standard.length % 4)) % 4))
}

const secretBytes = (key) => {
  if (key.text === "") throw new KeyProblem("Enter the secret.")
  if (/^\s*(-----BEGIN |\{\s*"kty")/.test(key.text)) throw new KeyProblem("That looks like a public or private key, not an HMAC secret. A token whose alg is HS256, HS384 or HS512 must be checked with the shared secret, so this one was not checked.")
  return key.base64 ? fromBase64(key.text) : encoder.encode(key.text)
}

const importParameters = (spec) => {
  if (spec.family === ECDSA) return { name: ECDSA, namedCurve: spec.curve }
  if (spec.family === ED25519) return { name: ED25519 }
  return { name: spec.family, hash: spec.hash }
}

const verifyParameters = (spec) => {
  if (spec.family === RSA_PSS) return { name: RSA_PSS, saltLength: spec.saltLength }
  if (spec.family === ECDSA) return { name: ECDSA, hash: spec.hash }
  return { name: spec.family }
}

const PEM = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/

const spkiBytes = (text) => {
  const match = PEM.exec(text)
  if (!match) throw new KeyProblem("The PEM block is incomplete. It must start with -----BEGIN PUBLIC KEY----- and end with -----END PUBLIC KEY-----.")
  const label = match[1]
  if (label.includes("PRIVATE")) throw new KeyProblem("That is a private key. Paste the public key, which starts with -----BEGIN PUBLIC KEY-----.")
  if (label === "RSA PUBLIC KEY") throw new KeyProblem("That is a PKCS#1 key (BEGIN RSA PUBLIC KEY). Convert it with: openssl rsa -RSAPublicKey_in -pubout")
  if (label !== "PUBLIC KEY") throw new KeyProblem(`A ${label} block is not a public key in SPKI form. Paste -----BEGIN PUBLIC KEY-----.`)
  const body = match[2].replace(/\s+/g, "")
  if (!/^[A-Za-z0-9+/]+=*$/.test(body)) throw new KeyProblem("The PEM body is not valid base64.")
  return base64ToBytes(body)
}

const publicJwk = (jwk, spec) => {
  if (jwk.kty !== spec.kty) throw new KeyProblem(`This key has kty ${JSON.stringify(jwk.kty)}, but the token's algorithm needs ${spec.needs}.`)
  if (spec.kty === "RSA") return { kty: "RSA", n: jwk.n, e: jwk.e }
  if (jwk.crv !== spec.curve) throw new KeyProblem(`This key is on curve ${JSON.stringify(jwk.crv)}, but the token's algorithm needs ${spec.curve}.`)
  return spec.kty === "EC" ? { kty: "EC", crv: jwk.crv, x: jwk.x, y: jwk.y } : { kty: "OKP", crv: jwk.crv, x: jwk.x }
}

const describeKids = (keys) => keys.map((key) => (isPlainObject(key) && typeof key.kid === "string" ? key.kid : "(none)")).join(", ")

const chooseJwk = (parsedJson, header) => {
  if (!isPlainObject(parsedJson)) throw new KeyProblem("A JWK must be a JSON object, and a JWKS an object with a keys array.")
  if (!Array.isArray(parsedJson.keys)) return parsedJson
  const keys = parsedJson.keys
  if (keys.length > MAX_JWKS_KEYS) throw new KeyProblem(`That key set has ${keys.length} keys. The limit is ${MAX_JWKS_KEYS}.`)
  if (typeof header.kid === "string") {
    const found = keys.find((key) => isPlainObject(key) && key.kid === header.kid)
    if (!found) throw new KeyProblem(`No key in the set has kid ${JSON.stringify(header.kid)}. The set has: ${describeKids(keys)}.`)
    return found
  }
  if (keys.length === 1 && isPlainObject(keys[0])) return keys[0]
  throw new KeyProblem(`The token has no kid and the set has ${keys.length} keys. Paste the one key that signed it.`)
}

const readJwk = (text, header, alg, spec) => {
  let parsedJson
  try {
    parsedJson = JSON.parse(text)
  } catch {
    throw new KeyProblem("That looks like JSON but could not be parsed.")
  }
  const jwk = chooseJwk(parsedJson, header)
  if (typeof jwk.alg === "string" && jwk.alg !== alg) throw new KeyProblem(`This key is for ${jwk.alg}, but the token uses ${alg}.`)
  if (jwk.use === "enc") throw new KeyProblem('This key has use "enc", so it is for encryption, not signatures.')
  if (Array.isArray(jwk.key_ops) && !jwk.key_ops.includes("verify")) throw new KeyProblem("This key does not allow the verify operation (key_ops).")
  return { jwk: publicJwk(jwk, spec), hasPrivate: Object.hasOwn(jwk, "d") }
}

async function importKey(spec, text, header, alg) {
  const subtle = globalThis.crypto.subtle
  const trimmed = text.trim()
  if (trimmed === "") throw new KeyProblem("Paste a public key (PEM) or a JWK or JWKS.")
  if (trimmed.startsWith("-----BEGIN")) return { key: await subtle.importKey("spki", spkiBytes(trimmed), importParameters(spec), false, ["verify"]), notes: [] }
  if (trimmed.startsWith("{")) {
    const { jwk, hasPrivate } = readJwk(trimmed, header, alg, spec)
    const notes = hasPrivate ? ["The JWK you pasted contains a private key. Only its public part was used. Do not paste private keys into any website."] : []
    return { key: await subtle.importKey("jwk", jwk, importParameters(spec), false, ["verify"]), notes }
  }
  throw new KeyProblem("Paste a PEM public key (-----BEGIN PUBLIC KEY-----) or a JWK or JWKS in JSON.")
}

const keyFailure = (error, alg, spec) => {
  if (error instanceof KeyProblem) return outcome(RESULT_ERROR, error.message)
  if (error?.name === "NotSupportedError" && spec.family === ED25519) return outcome(RESULT_ERROR, "This browser does not support Ed25519 in WebCrypto, so EdDSA tokens cannot be verified here. Try a current Chrome, Edge, Firefox or Safari.")
  if (error?.name === "NotSupportedError") return outcome(RESULT_ERROR, `This browser cannot verify ${alg}.`)
  const needs = spec.needs ? ` ${alg} needs ${spec.needs}.` : ""
  return outcome(RESULT_ERROR, `That key could not be used.${needs}`)
}

const signatureLengthProblem = (spec, alg, signature) => {
  if (spec.family !== ECDSA || signature.length === spec.size * 2) return ""
  return `${alg} signatures are ${spec.size * 2} bytes (r and s, ${spec.size} bytes each). This one is ${signature.length} bytes. If it came from a library that outputs DER, it is not a valid JWS signature.`
}

export async function verifySignature(parsed, key) {
  const alg = parsed.header.alg
  if (typeof alg === "string" && alg.toLowerCase() === "none") return outcome(RESULT_NONE, "alg is none, so there is no signature to verify.")
  if (!isSupported(alg)) return outcome(RESULT_ERROR, `The algorithm ${typeof alg === "string" ? JSON.stringify(alg) : "in this header"} is not supported. This tool verifies ${SUPPORTED_ALGORITHMS.join(", ")}.`)
  if (!globalThis.crypto?.subtle) return outcome(RESULT_ERROR, "This browser does not offer WebCrypto here. It needs a secure page (https or localhost).")
  if (key.text.length > MAX_KEY_CHARS) return outcome(RESULT_ERROR, `That key is over ${MAX_KEY_CHARS / KILOBYTE} KB.`)
  const spec = ALGORITHMS.get(alg)
  const lengthProblem = signatureLengthProblem(spec, alg, parsed.signature)
  let imported
  try {
    imported = spec.family === HMAC
      ? { key: await globalThis.crypto.subtle.importKey("raw", secretBytes(key), { name: HMAC, hash: spec.hash }, false, ["verify"]), notes: [] }
      : await importKey(spec, key.text, parsed.header, alg)
  } catch (error) {
    return keyFailure(error, alg, spec)
  }
  if (lengthProblem) return { ...outcome(RESULT_INVALID, lengthProblem), notes: imported.notes }
  try {
    const verified = await globalThis.crypto.subtle.verify(verifyParameters(spec), imported.key, parsed.signature, encoder.encode(parsed.signingInput))
    return { ...outcome(verified ? RESULT_VALID : RESULT_INVALID, verified ? `The ${alg} signature matches this key.` : "The signature does not match this key. The key is wrong, the algorithm is wrong, or the token was changed."), notes: imported.notes }
  } catch (error) {
    return keyFailure(error, alg, spec)
  }
}
