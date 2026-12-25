import { isPlainObject, parseJSON } from '../dataUtils'
import { withoutBom } from '../json/bom'
import { parseExact } from '../json/exactJson'

export const EMPTY_VARIABLES = '{}'

export const parseVariables = (text) => (text.trim() === '' ? {} : parseJSON(text, null))

export function parseExactVariables(text) {
  if (text.trim() === '') return {}
  try {
    return parseExact(withoutBom(text))
  } catch {
    return null
  }
}

export const missingFrom = (current, additions) => (
  Object.fromEntries(Object.entries(additions).filter(([name]) => !Object.hasOwn(current, name)))
)

export const mergeVariables = (existing, incoming) => {
  const current = parseVariables(existing)
  const additions = parseVariables(incoming)
  if (!isPlainObject(current) || !isPlainObject(additions)) return null
  const added = Object.entries(missingFrom(current, additions))
  if (added.length === 0) return existing
  if (Object.keys(current).length === 0) return incoming
  const end = existing.lastIndexOf('}')
  const entries = added.map(([name, value]) => `${JSON.stringify(name)}: ${JSON.stringify(value)}`).join(',\n  ')
  return `${existing.slice(0, end).trimEnd()},\n  ${entries}\n${existing.slice(end)}`
}

export const marksFor = (meta, names) => {
  const marks = parseVariables(meta || '')
  return JSON.stringify(isPlainObject(marks) ? Object.fromEntries(Object.entries(marks).filter(([name]) => names.includes(name))) : {})
}
