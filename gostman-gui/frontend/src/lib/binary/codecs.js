import { decodeCbor, encodeCbor } from './cbor'
import { decodeMessagePack, encodeMessagePack } from './messagePack'
import { decodedJson } from './values'
import { exactEntries, exactObject, isExactNumber, parseExact } from '../json/exactJson'

const CODECS = {
  msgpack: { decode: decodeMessagePack, encode: encodeMessagePack },
  cbor: { decode: decodeCbor, encode: encodeCbor },
}

export const decodeToJson = (name, bytes) => decodedJson(CODECS[name].decode(bytes))

const INTEGER_TEXT = /^-?\d+$/
const LOWEST_INT64 = -(2n ** 63n)
const HIGHEST_UINT64 = 2n ** 64n - 1n

function numberOf(text) {
  const number = Number(text)
  if (!INTEGER_TEXT.test(text) || Number.isSafeInteger(number)) return number
  const integer = BigInt(text)
  if (integer < LOWEST_INT64 || integer > HIGHEST_UINT64) throw new RangeError(`The integer ${text} does not fit in 64 bits`)
  return integer
}

function encodable(value) {
  if (isExactNumber(value)) return numberOf(value.text)
  if (Array.isArray(value)) return value.map(encodable)
  if (value !== null && typeof value === 'object') return exactObject(exactEntries(value).map(([key, member]) => [key, encodable(member)]))
  return value
}

export const encodeJson = (name, text) => CODECS[name].encode(encodable(parseExact(text)))
