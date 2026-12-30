export { bytesToBase64 } from '../base64'

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const BASE64_PAD = '='
const REPLACEMENT = 0xfffd

export const utf8Encode = (text) => new TextEncoder().encode(text)

const sequenceLength = (lead) => {
  if (lead < 0x80) return 1
  if (lead >= 0xf0 && lead < 0xf8) return 4
  if (lead >= 0xe0) return 3
  return lead >= 0xc0 ? 2 : 0
}

const LEAD_MASKS = { 1: 0x7f, 2: 0x1f, 3: 0x0f, 4: 0x07 }

function codePointAt(bytes, start, length) {
  let point = bytes[start] & LEAD_MASKS[length]
  for (let offset = 1; offset < length; offset += 1) {
    const byte = bytes[start + offset]
    if ((byte & 0xc0) !== 0x80) return null
    point = (point << 6) | (byte & 0x3f)
  }
  return point
}

export function utf8Decode(bytes) {
  let text = ''
  let index = 0
  while (index < bytes.length) {
    const length = sequenceLength(bytes[index])
    const point = length === 0 || index + length > bytes.length ? null : codePointAt(bytes, index, length)
    text += String.fromCodePoint(point === null || point > 0x10ffff ? REPLACEMENT : point)
    index += point === null ? 1 : length
  }
  return text
}

const URL_SAFE = { '-': '+', _: '/' }

export function base64ToBytes(text) {
  const symbols = Array.from(text.trim(), (symbol) => URL_SAFE[symbol] || symbol).filter((symbol) => symbol !== BASE64_PAD)
  const bytes = []
  let bits = 0
  let held = 0
  for (const symbol of symbols) {
    const value = BASE64_ALPHABET.indexOf(symbol)
    if (value < 0) throw new Error('The text is not valid base64.')
    bits = (bits << 6) | value
    held += 6
    if (held >= 8) {
      held -= 8
      bytes.push((bits >> held) & 0xff)
    }
  }
  return Uint8Array.from(bytes)
}

export const bytesToHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

export function hexToBytes(text) {
  const digits = text.trim()
  if (digits.length % 2 !== 0 || digits.split('').some((digit) => !'0123456789abcdefABCDEF'.includes(digit))) {
    throw new Error('The text is not valid hexadecimal.')
  }
  return Uint8Array.from({ length: digits.length / 2 }, (_, index) => parseInt(digits.slice(index * 2, index * 2 + 2), 16))
}
