export const ENCODING_BASE64 = 'base64'
export const ENCODING_UTF8 = 'utf8'

const CHUNK_SIZE = 0x8000

export function bytesToBase64(bytes) {
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += CHUNK_SIZE) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + CHUNK_SIZE))
  }
  return btoa(binary)
}

export function textToBase64(text) {
  return bytesToBase64(new TextEncoder().encode(text))
}

export function base64ByteLength(base64) {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding)
}

function decodeWithAtob(base64) {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

export function base64ToBytes(base64) {
  if (typeof Uint8Array.fromBase64 !== 'function') return decodeWithAtob(base64)
  try {
    return Uint8Array.fromBase64(base64)
  } catch {
    return decodeWithAtob(base64)
  }
}
