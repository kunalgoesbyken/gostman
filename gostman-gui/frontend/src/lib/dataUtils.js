import { withoutBom } from './json/bom'
import { isExactNumber } from './json/exactJson'
import { SCHEME_SEPARATOR } from './webAddress'

export function toggled(selection, key) {
  const next = new Set(selection)
  if (!next.delete(key)) next.add(key)
  return next
}

export function parseJSON(jsonString, defaultValue = {}) {
  if (!jsonString || jsonString.trim() === '') return defaultValue
  try {
    return JSON.parse(withoutBom(jsonString))
  } catch {
    return defaultValue
  }
}

export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && !isExactNumber(value)
}

export function isEqual(first, second) {
  if (first === second) return true
  if (Array.isArray(first) && Array.isArray(second)) {
    return first.length === second.length && first.every((item, index) => isEqual(item, second[index]))
  }
  if (!isPlainObject(first) || !isPlainObject(second)) return false
  const keys = Object.keys(first)
  return keys.length === Object.keys(second).length && keys.every((key) => Object.hasOwn(second, key) && isEqual(first[key], second[key]))
}

export const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

export function omit(object, ...keys) {
  const rest = { ...object }
  for (const key of keys) delete rest[key]
  return rest
}

export const asArray = (value) => (Array.isArray(value) ? value : [])

export const stringOr = (value) => (typeof value === 'string' ? value : '')

export const lookup = (table, key) => (Object.hasOwn(table, key) ? table[key] : undefined)

export const pluralize = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`

const startsWithAddress = (text) => text.split(' ', 1)[0].includes(SCHEME_SEPARATOR)

export const asSentence = (text) => (startsWithAddress(text) ? text : text.charAt(0).toUpperCase() + text.slice(1))

export function moveAt(items, from, offset) {
  const to = from + offset
  if (from < 0 || to < 0 || to >= items.length) return items
  const moved = [...items]
  moved.splice(to, 0, moved.splice(from, 1)[0])
  return moved
}
