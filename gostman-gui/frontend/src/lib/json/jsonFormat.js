import { JSON_FORMAT_TEXT as TEXT } from './jsonFormatText'

const INDENT = '  '
const MAX_DEPTH = 512
const REFERENCE_OPEN = '{{'
const REFERENCE_CLOSE = '}}'
const WHITESPACE = new Set([' ', '\t', '\n', '\r', '﻿'])
const LITERALS = ['true', 'false', 'null']
const SIMPLE_ESCAPES = new Set(['"', '\\', '/', 'b', 'f', 'n', 'r', 't'])
const HEX_DIGIT = /^[0-9a-fA-F]$/
const FIRST_CONTROL = ' '

class JsonProblem extends Error {
  constructor(offset, message) {
    super(message)
    this.offset = offset
  }
}

const isDigit = (character) => character >= '0' && character <= '9'

const describe = (character) => (character === undefined ? TEXT.endOfText : JSON.stringify(character))

function createReader(text, allowComments = false) {
  let at = 0
  let collected = []
  const fail = (message, offset = at) => {
    throw new JsonProblem(offset, message)
  }
  const peek = () => text[at]
  const readComment = () => {
    if (!allowComments || text[at] !== '/') return false
    const start = at
    if (text[at + 1] === '/') {
      at += 2
      while (at < text.length && text[at] !== '\n' && text[at] !== '\r') at += 1
      collected.push({ text: text.slice(start, at), start })
      return true
    }
    if (text[at + 1] === '*') {
      at += 2
      while (at + 1 < text.length && !(text[at] === '*' && text[at + 1] === '/')) at += 1
      if (at + 1 >= text.length) fail(TEXT.unexpectedEnd, start)
      at += 2
      collected.push({ text: text.slice(start, at), start })
      return true
    }
    return false
  }
  const skipSpace = () => {
    while (at < text.length) {
      if (WHITESPACE.has(text[at])) at += 1
      else if (!readComment()) break
    }
  }
  const skipLineSpaceAndComments = () => {
    const inline = []
    while (at < text.length) {
      const ch = text[at]
      if (ch === ' ' || ch === '\t') {
        at += 1
      } else if (allowComments && ch === '/') {
        const prevCount = collected.length
        if (!readComment()) break
        inline.push(collected.pop().text)
        if (prevCount !== collected.length) break
      } else {
        break
      }
    }
    return inline
  }
  const takeComments = () => {
    const out = collected
    collected = []
    return out
  }
  const take = () => text[at++]
  const position = () => at
  const startsWith = (prefix) => text.startsWith(prefix, at)
  const slice = (start) => text.slice(start, at)
  const advance = (count) => {
    at += count
  }
  const isDone = () => at >= text.length
  return { text, allowComments, fail, peek, skipSpace, skipLineSpaceAndComments, takeComments, take, position, startsWith, slice, advance, isDone }
}

function readReference(reader) {
  const start = reader.position()
  const end = reader.text.indexOf(REFERENCE_CLOSE, start + REFERENCE_OPEN.length)
  if (end === -1) reader.fail(TEXT.unclosedReference, start)
  reader.advance(end + REFERENCE_CLOSE.length - start)
  return reader.slice(start)
}

function readEscape(reader) {
  const escaped = reader.take()
  if (SIMPLE_ESCAPES.has(escaped)) return
  if (escaped !== 'u') reader.fail(TEXT.badEscape, reader.position() - 2)
  for (let digit = 0; digit < 4; digit += 1) {
    if (!HEX_DIGIT.test(reader.peek() ?? '')) reader.fail(TEXT.badEscape, reader.position())
    reader.advance(1)
  }
}

function readString(reader) {
  const start = reader.position()
  reader.advance(1)
  for (;;) {
    if (reader.isDone()) reader.fail(TEXT.unclosedString, start)
    const character = reader.take()
    if (character === '"') return reader.slice(start)
    if (character === '\\') readEscape(reader)
    else if (character === '\n' || character === '\r') reader.fail(TEXT.lineBreakInString, reader.position() - 1)
    else if (character < FIRST_CONTROL) reader.fail(TEXT.controlInString, reader.position() - 1)
  }
}

function readDigits(reader, start) {
  if (!isDigit(reader.peek())) reader.fail(TEXT.badNumber, start)
  while (isDigit(reader.peek())) reader.advance(1)
}

function readNumber(reader) {
  const start = reader.position()
  if (reader.peek() === '-') reader.advance(1)
  if (reader.peek() === '0') reader.advance(1)
  else readDigits(reader, start)
  if (reader.peek() === '.') {
    reader.advance(1)
    readDigits(reader, start)
  }
  if (reader.peek() === 'e' || reader.peek() === 'E') {
    reader.advance(1)
    if (reader.peek() === '+' || reader.peek() === '-') reader.advance(1)
    readDigits(reader, start)
  }
  return reader.slice(start)
}

function readLiteral(reader) {
  const literal = LITERALS.find((candidate) => reader.startsWith(candidate))
  if (!literal) reader.fail(TEXT.unexpected(describe(reader.peek())))
  reader.advance(literal.length)
  return literal
}

const pad = (depth) => INDENT.repeat(depth)

function formatBlock(open, close, items, trailingComments, depth) {
  if (items.length === 0 && trailingComments.length === 0) return `${open}${close}`
  const innerPad = pad(depth + 1)
  const lines = []
  items.forEach((item, index) => {
    for (const comment of item.before) lines.push(`${innerPad}${comment.text}`)
    const isLast = index === items.length - 1
    const keepComma = !isLast || (item.hasComma && trailingComments.length > 0)
    const comma = keepComma ? ',' : ''
    const inline = item.inline.length > 0 ? ` ${item.inline.join(' ')}` : ''
    lines.push(`${innerPad}${item.value}${comma}${inline}`)
  })
  for (const comment of trailingComments) lines.push(`${innerPad}${comment.text}`)
  return `${open}\n${lines.join('\n')}\n${pad(depth)}${close}`
}

function readKey(reader) {
  if (reader.peek() === '"') return readString(reader)
  if (reader.startsWith(REFERENCE_OPEN)) return readReference(reader)
  return reader.fail(reader.isDone() ? TEXT.unexpectedEnd : TEXT.expectedKey)
}

function readMembers(reader, depth, { closer, readMember, missingEnd }) {
  const items = []
  reader.advance(1)
  reader.skipSpace()
  let pending = reader.takeComments()
  if (reader.peek() === closer) {
    reader.advance(1)
    return { items, trailingComments: pending }
  }
  for (;;) {
    const before = pending
    const value = readMember()
    const beforeCommaInline = reader.allowComments ? reader.skipLineSpaceAndComments() : []
    reader.skipSpace()
    const skippedBeforeComma = reader.takeComments()
    const separator = reader.position()
    if (reader.peek() === closer) {
      reader.advance(1)
      items.push({ before, value, inline: beforeCommaInline, hasComma: false })
      return { items, trailingComments: skippedBeforeComma }
    }
    if (reader.peek() !== ',') reader.fail(reader.isDone() ? TEXT.unexpectedEnd : missingEnd)
    reader.advance(1)
    const afterCommaInline = reader.allowComments ? reader.skipLineSpaceAndComments() : []
    reader.skipSpace()
    pending = reader.takeComments()
    const inline = [...beforeCommaInline, ...afterCommaInline]
    if (reader.peek() === closer) {
      if (!reader.allowComments) reader.fail(TEXT.trailingComma(closer), separator)
      reader.advance(1)
      const trailingComments = [...skippedBeforeComma, ...pending]
      items.push({ before, value, inline, hasComma: true })
      return { items, trailingComments }
    }
    items.push({ before, value, inline, hasComma: true })
    if (skippedBeforeComma.length > 0) pending = [...skippedBeforeComma, ...pending]
  }
}

function readObject(reader, depth) {
  const readMember = () => {
    const key = readKey(reader)
    reader.skipSpace()
    if (reader.peek() !== ':') reader.fail(reader.isDone() ? TEXT.unexpectedEnd : TEXT.expectedColon)
    reader.advance(1)
    reader.skipSpace()
    return `${key}: ${readValue(reader, depth + 1)}`
  }
  const { items, trailingComments } = readMembers(reader, depth, { closer: '}', readMember, missingEnd: TEXT.expectedObjectEnd })
  return formatBlock('{', '}', items, trailingComments, depth)
}

function readArray(reader, depth) {
  const readMember = () => readValue(reader, depth + 1)
  const { items, trailingComments } = readMembers(reader, depth, { closer: ']', readMember, missingEnd: TEXT.expectedArrayEnd })
  return formatBlock('[', ']', items, trailingComments, depth)
}

function readValue(reader, depth) {
  if (depth > MAX_DEPTH) reader.fail(TEXT.tooDeep)
  reader.skipSpace()
  const character = reader.peek()
  if (character === undefined) return reader.fail(TEXT.unexpectedEnd)
  if (reader.startsWith(REFERENCE_OPEN)) return readReference(reader)
  if (character === '{') return readObject(reader, depth)
  if (character === '[') return readArray(reader, depth)
  if (character === '"') return readString(reader)
  if (character === '-' || isDigit(character)) return readNumber(reader)
  return readLiteral(reader)
}

export function lineAndColumn(text, offset) {
  const before = text.slice(0, offset)
  const line = before.split('\n').length
  return { line, column: offset - before.lastIndexOf('\n') }
}

function problemOf(text, error) {
  if (!(error instanceof JsonProblem)) throw error
  return { offset: error.offset, message: error.message, ...lineAndColumn(text, error.offset) }
}

export function formatJson(text, { comments = false } = {}) {
  const reader = createReader(text, comments)
  try {
    reader.skipSpace()
    const leading = reader.takeComments()
    if (comments && reader.isDone()) return { text }
    const formatted = readValue(reader, 0)
    reader.skipSpace()
    const trailing = reader.takeComments()
    if (!reader.isDone()) reader.fail(TEXT.extraText)
    const parts = [
      ...leading.map((comment) => comment.text),
      formatted,
      ...trailing.map((comment) => comment.text),
    ]
    return { text: parts.join('\n') }
  } catch (error) {
    return { error: problemOf(text, error) }
  }
}

export const findJsonProblem = (text, options) => formatJson(text, options).error ?? null
