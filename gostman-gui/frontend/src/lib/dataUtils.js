import { withoutBom } from './json/bom'
import { isExactNumber } from './json/exactJson'

const KILOBYTE = 1024
const MEGABYTE = KILOBYTE * KILOBYTE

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

const startsWithAddress = (text) => text.split(' ', 1)[0].includes('://')

export const asSentence = (text) => (startsWithAddress(text) ? text : text.charAt(0).toUpperCase() + text.slice(1))

export function formatSize(bytes) {
  if (bytes < KILOBYTE) return `${bytes} B`
  if (bytes < MEGABYTE) return `${(bytes / KILOBYTE).toFixed(1)} KB`
  return `${(bytes / MEGABYTE).toFixed(2)} MB`
}
