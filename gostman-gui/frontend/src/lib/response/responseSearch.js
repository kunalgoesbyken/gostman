import { evaluateJsonPath } from '../request/chaining'
import { JSON_INDENT, stringifyExact } from '../json/exactJson'
import { RESPONSE_TEXT } from './responseText'

export const SEARCH_DEBOUNCE_MS = 200

export function stepIndex(current, count, direction) {
  if (count === 0) return 0
  return (current + direction + count) % count
}

export function filterJson(json, path, readExact) {
  const trimmed = path.trim()
  if (trimmed === '') return { active: false }
  const { value, error } = evaluateJsonPath(json, trimmed, readExact)
  if (error) return { active: true, error: RESPONSE_TEXT.invalidJsonPath(error) }
  if (value === undefined) return { active: true, error: RESPONSE_TEXT.noPathMatch }
  return { active: true, value, text: stringifyExact(value, JSON_INDENT) }
}
