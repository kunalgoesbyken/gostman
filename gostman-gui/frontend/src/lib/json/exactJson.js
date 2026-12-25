import { withoutBom } from './bom'

const WHITESPACE = ' \t\n\r'
const NUMBER_CHARACTERS = '+-0123456789.eE'
const JSON_NUMBER = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/u
const LITERALS = { t: ['true', true], f: ['false', false], n: ['null', null] }
const INDEX_KEY = /^(0|[1-9]\d*)$/u
const WRITTEN_ORDER = Symbol('writtenOrder')
export const JSON_INDENT = 2

const written = new WeakMap()

class ExactNumber {
  constructor(text) {
    this.text = text
  }

  toJSON() {
    return Number(this.text)
  }

  toString() {
    return this.text
  }

  valueOf() {
    return Number(this.text)
  }
}

function compactJson(text) {
  const kept = []
  let inString = false
  let escaped = false
  for (const character of text) {
    if (inString) {
      kept.push(character)
      if (escaped) escaped = false
      else if (character === '\\') escaped = true
      else if (character === '"') inString = false
    } else if (!WHITESPACE.includes(character)) {
      kept.push(character)
      if (character === '"') inString = true
    }
  }
  return kept.join('')
}

export const isJsonNumber = (text) => JSON_NUMBER.test(text)

export const isExactNumber = (value) => value instanceof ExactNumber

export const keysInOrder = (holder) => holder[WRITTEN_ORDER] ?? Object.keys(holder)

export const exactEntries = (holder) => keysInOrder(holder).map((key) => [key, holder[key]])

function setOwn(holder, key, value) {
  Object.defineProperty(holder, key, { value, enumerable: true, writable: true, configurable: true })
}

export function exactObject(entries) {
  const holder = {}
  const keys = []
  for (const [key, value] of entries) {
    setOwn(holder, key, value)
    keys.push(key)
  }
  if (keys.some((key) => INDEX_KEY.test(key))) Object.defineProperty(holder, WRITTEN_ORDER, { value: [...new Set(keys)] })
  return holder
}

function reader(text) {
  let at = 0
  const remember = (start, holder) => {
    written.set(holder, text.slice(start, at))
    return holder
  }
  const skip = () => {
    while (at < text.length && WHITESPACE.includes(text[at])) at += 1
  }
  const scan = (accepts) => {
    const start = at
    while (at < text.length && accepts(at)) at += 1
    return text.slice(start, at)
  }
  const string = () => {
    const start = at
    at += 1
    while (text[at] !== '"') at += text[at] === '\\' ? 2 : 1
    at += 1
    return JSON.parse(text.slice(start, at))
  }
  const items = (close, readItem) => {
    at += 1
    skip()
    while (text[at] !== close) {
      readItem()
      skip()
      if (text[at] === ',') at += 1
      skip()
    }
    at += 1
  }
  const array = () => {
    const list = []
    items(']', () => list.push(value()))
    return list
  }
  const object = () => {
    const entries = []
    items('}', () => {
      const key = string()
      skip()
      at += 1
      entries.push([key, value()])
    })
    return exactObject(entries)
  }
  const value = () => {
    skip()
    const start = at
    const first = text[at]
    if (first === '{') return remember(start, object())
    if (first === '[') return remember(start, array())
    if (first === '"') return string()
    if (LITERALS[first]) {
      const [word, literal] = LITERALS[first]
      at += word.length
      return literal
    }
    return new ExactNumber(scan((position) => NUMBER_CHARACTERS.includes(text[position])))
  }
  return value
}

export function parseExact(text) {
  JSON.parse(text)
  return reader(text)()
}

export const exactText = (value) => {
  if (value instanceof ExactNumber) return value.text
  return typeof value === 'object' ? compactJson(written.get(value)) : String(value)
}

const isObject = (value) => value !== null && typeof value === 'object'

export const exactNumbersIn = (value) => {
  if (value instanceof ExactNumber) return [value.text]
  return isObject(value) ? Object.values(value).flatMap(exactNumbersIn) : []
}

function wrap(open, close, parts, indent, depth) {
  if (parts.length === 0) return `${open}${close}`
  if (indent === 0) return `${open}${parts.join(',')}${close}`
  const inner = ' '.repeat(indent * (depth + 1))
  return `${open}\n${inner}${parts.join(`,\n${inner}`)}\n${' '.repeat(indent * depth)}${close}`
}

export function stringifyExact(value, indent = 0, depth = 0) {
  if (value instanceof ExactNumber) return value.text
  if (Array.isArray(value)) {
    return wrap('[', ']', value.map((item) => stringifyExact(item === undefined ? null : item, indent, depth + 1)), indent, depth)
  }
  if (isObject(value)) {
    const separator = indent === 0 ? ':' : ': '
    const kept = exactEntries(value).filter(([, item]) => item !== undefined && typeof item !== 'function')
    return wrap('{', '}', kept.map(([key, item]) => `${JSON.stringify(key)}${separator}${stringifyExact(item, indent, depth + 1)}`), indent, depth)
  }
  return JSON.stringify(value) ?? 'null'
}

const printsBack = (text) => String(Number(text)) === text

export const exactValue = (value) => {
  if (value instanceof ExactNumber) return printsBack(value.text) ? Number(value.text) : value.text
  return isObject(value) ? stringifyExact(value) : value
}

export const plainValue = (value) => (isObject(value) ? JSON.parse(stringifyExact(value)) : value)

export const prettyJson = (text) => stringifyExact(parseExact(withoutBom(text)), JSON_INDENT)
