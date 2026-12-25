import { evaluateJsonPath } from '../request/chaining'
import { RESPONSE_TEXT } from './responseText'

export const SEARCH_DEBOUNCE_MS = 200

export function stepIndex(current, count, direction) {
  if (count === 0) return 0
  return (current + direction + count) % count
}

export function filterJson(json, path) {
  const trimmed = path.trim()
  if (trimmed === '') return { active: false }
  const { value, error } = evaluateJsonPath(json, trimmed)
  if (error) return { active: true, error: RESPONSE_TEXT.invalidJsonPath(error) }
  if (value === undefined) return { active: true, error: RESPONSE_TEXT.noPathMatch }
  return { active: true, value, text: JSON.stringify(value, null, 2) }
}
