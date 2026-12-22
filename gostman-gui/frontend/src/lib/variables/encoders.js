const STANDARD_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const PADDING = '='
const HEX = '0123456789ABCDEF'
const REPLACEMENT = 0xfffd
const SURROGATE_START = 0xd800
const LOW_SURROGATE_START = 0xdc00
const SURROGATE_END = 0xe000
const ASTRAL_START = 0x10000
const UNRESERVED_MARKS = '-_.~'
const SPACE = 0x20

function pointAt(text, index) {
  const unit = text.charCodeAt(index)
  if (unit < SURROGATE_START || unit >= SURROGATE_END) return unit
  const next = text.charCodeAt(index + 1)
  if (unit < LOW_SURROGATE_START && next >= LOW_SURROGATE_START && next < SURROGATE_END) {
    return ((unit - SURROGATE_START) << 10) + (next - LOW_SURROGATE_START) + ASTRAL_START
  }
  return REPLACEMENT
}

export function utf8Length(text) {
  let length = 0
  for (let index = 0; index < text.length; index += 1) {
    const point = pointAt(text, index)
    if (point >= ASTRAL_START) index += 1
    length += point < 0x80 ? 1 : point < 0x800 ? 2 : point < ASTRAL_START ? 3 : 4
  }
  return length
}

function utf8Bytes(text) {
  const bytes = []
  for (let index = 0; index < text.length; index += 1) {
    const point = pointAt(text, index)
    if (point >= ASTRAL_START) index += 1
    if (point < 0x80) bytes.push(point)
    else if (point < 0x800) bytes.push(0xc0 | (point >> 6), 0x80 | (point & 0x3f))
    else if (point < ASTRAL_START) bytes.push(0xe0 | (point >> 12), 0x80 | ((point >> 6) & 0x3f), 0x80 | (point & 0x3f))
    else bytes.push(0xf0 | (point >> 18), 0x80 | ((point >> 12) & 0x3f), 0x80 | ((point >> 6) & 0x3f), 0x80 | (point & 0x3f))
  }
  return bytes
}

function base64Of(text, alphabet, padding) {
  const bytes = utf8Bytes(text)
  const groups = []
  for (let index = 0; index < bytes.length; index += 3) {
    const left = bytes[index]
    const middle = bytes[index + 1]
    const right = bytes[index + 2]
    const chunk = (left << 16) | ((middle ?? 0) << 8) | (right ?? 0)
    groups.push(
      alphabet[(chunk >> 18) & 0x3f] + alphabet[(chunk >> 12) & 0x3f]
      + (middle === undefined ? padding : alphabet[(chunk >> 6) & 0x3f])
      + (right === undefined ? padding : alphabet[chunk & 0x3f]),
    )
  }
  return groups.join('')
}

const isUnreserved = (byte) => (
  (byte >= 0x30 && byte <= 0x39) || (byte >= 0x41 && byte <= 0x5a) || (byte >= 0x61 && byte <= 0x7a) || UNRESERVED_MARKS.includes(String.fromCharCode(byte))
)

const escapedByte = (byte) => {
  if (isUnreserved(byte)) return String.fromCharCode(byte)
  return byte === SPACE ? '+' : `%${HEX[byte >> 4]}${HEX[byte & 0xf]}`
}

export const ENCODERS = new Map([
  ['$base64', (text) => base64Of(text, STANDARD_ALPHABET, PADDING)],
  ['$base64Url', (text) => base64Of(text, URL_ALPHABET, '')],
  ['$urlEncode', (text) => utf8Bytes(text).map(escapedByte).join('')],
])
