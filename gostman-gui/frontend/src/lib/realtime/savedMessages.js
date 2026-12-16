import { isPlainObject, stringOr } from '../dataUtils'

export function readSavedMessages(json) {
  let parsed
  try {
    parsed = JSON.parse(json || '[]')
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []
  return parsed
    .filter((entry) => isPlainObject(entry) && stringOr(entry.name).trim())
    .map((entry) => ({ name: entry.name.trim(), body: stringOr(entry.body), target: stringOr(entry.target) }))
}

const write = (messages) => (messages.length === 0 ? '' : JSON.stringify(messages))

export function saveMessage(json, message) {
  const others = readSavedMessages(json).filter((entry) => entry.name !== message.name)
  return write([...others, message])
}

export const removeMessage = (json, name) => write(readSavedMessages(json).filter((entry) => entry.name !== name))
