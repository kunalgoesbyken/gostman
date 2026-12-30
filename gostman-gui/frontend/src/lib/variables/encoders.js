import { bytesToBase64, utf8Encode } from '../scripting/encoding'

const HEX = '0123456789ABCDEF'
const UNRESERVED_MARKS = '-_.~'
const SPACE = 0x20
const URL_SAFE_SYMBOLS = { '+': '-', '/': '_', '=': '' }

const isUnreserved = (byte) => (
  (byte >= 0x30 && byte <= 0x39) || (byte >= 0x41 && byte <= 0x5a) || (byte >= 0x61 && byte <= 0x7a) || UNRESERVED_MARKS.includes(String.fromCharCode(byte))
)

const escapedByte = (byte) => {
  if (isUnreserved(byte)) return String.fromCharCode(byte)
  return byte === SPACE ? '+' : `%${HEX[byte >> 4]}${HEX[byte & 0xf]}`
}

const base64Of = (text) => bytesToBase64(utf8Encode(text))

export const ENCODERS = new Map([
  ['$base64', base64Of],
  ['$base64Url', (text) => Array.from(base64Of(text), (symbol) => URL_SAFE_SYMBOLS[symbol] ?? symbol).join('')],
  ['$urlEncode', (text) => Array.from(utf8Encode(text), escapedByte).join('')],
])
