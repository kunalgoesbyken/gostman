import { ENCODERS } from './encoders'

const CALL_OPEN = '('
const CALL_CLOSE = ')'

const ENGINE_SPACE = new Set('\t\n\v\f\r \u0085\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000')
const LONE_SURROGATE = /[\ud800-\udfff]/gu
const REPLACEMENT = '\ufffd'

export function trimName(text) {
  let start = 0
  let end = text.length
  while (start < end && ENGINE_SPACE.has(text[start])) start += 1
  while (end > start && ENGINE_SPACE.has(text[end - 1])) end -= 1
  return text.slice(start, end)
}

export const engineName = (name) => name.replace(LONE_SURROGATE, REPLACEMENT)

export const PROMPT_PREFIX = '?'

export const isPromptName = (name) => name.startsWith(PROMPT_PREFIX) && name.length > PROMPT_PREFIX.length

export const promptTarget = (name) => trimName(name.slice(PROMPT_PREFIX.length))

export function splitCall(name) {
  const open = name.indexOf(CALL_OPEN)
  return open < 0 || !name.endsWith(CALL_CLOSE) ? null : { base: name.slice(0, open), tail: name.slice(open) }
}

export const argumentOf = (call) => trimName(call.tail.slice(1, -1))

export const isEncoderBase = (base) => ENCODERS.has(base)

export const isEncodedName = (name) => ENCODERS.has(splitCall(name)?.base)

export const unencodedName = (name) => (isEncodedName(name) ? unencodedName(argumentOf(splitCall(name))) : name)
