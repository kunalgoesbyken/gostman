const encoder = new TextEncoder()

export const utf8Length = (text) => encoder.encode(text).length

export function cutAtBytes(text, limit) {
  if (utf8Length(text) <= limit) return text
  let used = 0
  let end = 0
  for (const character of text) {
    used += utf8Length(character)
    if (used > limit) break
    end += character.length
  }
  return text.slice(0, end)
}
