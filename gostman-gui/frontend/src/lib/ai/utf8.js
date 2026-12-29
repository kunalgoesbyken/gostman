import { utf8ByteLength } from '../byteUnits'

export function cutAtBytes(text, limit) {
  if (utf8ByteLength(text) <= limit) return text
  let used = 0
  let end = 0
  for (const character of text) {
    used += utf8ByteLength(character)
    if (used > limit) break
    end += character.length
  }
  return text.slice(0, end)
}
