import { withoutBom } from './json/bom'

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
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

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
