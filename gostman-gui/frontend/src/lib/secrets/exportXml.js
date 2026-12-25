const TAG_OPEN = '<'
const TAG_CLOSE = '>'
const END_MARK = '/'
const SELF_CLOSE = '/>'
const DECLARATION_MARK = '!'
const PREFIX_SEPARATOR = ':'
const ATTRIBUTE_MARK = '='
const NAMESPACE_NAME = 'xmlns'
const QUOTES = ['"', "'"]
const SPACES = ' \t\r\n'
const NAME_ENDS = `${SPACES}=/>`
const NAME = /^[^\s/>]+/
const SPANS = [
  { open: '<!--', close: '-->', isText: false, isComment: true },
  { open: '<![CDATA[', close: ']]>', isText: true },
  { open: '<?', close: '?>', isText: false },
]

const localName = (name) => name.slice(name.indexOf(PREFIX_SEPARATOR) + 1)

const isNamespaceDeclaration = (name) => name === NAMESPACE_NAME || name.startsWith(`${NAMESPACE_NAME}${PREFIX_SEPARATOR}`)

const skipSpace = (text, from) => {
  let at = from
  while (at < text.length && SPACES.includes(text[at])) at += 1
  return at
}

function tagEnd(source, from) {
  let quote = ''
  for (let at = from; at < source.length; at += 1) {
    const char = source[at]
    if (quote !== '') {
      if (char === quote) quote = ''
    } else if (QUOTES.includes(char)) quote = char
    else if (char === TAG_CLOSE) return at + 1
  }
  return -1
}

function readMarkup(source, at) {
  for (const { open, close, isText, isComment } of SPANS) {
    if (!source.startsWith(open, at)) continue
    const closeAt = source.indexOf(close, at + open.length)
    if (closeAt < 0) return null
    const inner = source.slice(at + open.length, closeAt)
    return { end: closeAt + close.length, text: isText ? inner : null, ...(isComment && { comment: inner }) }
  }
  const end = tagEnd(source, at + 1)
  const body = end < 0 ? '' : source.slice(at + 1, end - 1)
  if (end < 0 || body === '' || SPACES.includes(body[0])) return null
  if (body.startsWith(DECLARATION_MARK)) return { end, text: null }
  if (body.startsWith(END_MARK)) return { end, text: null, closes: true }
  const selfClosing = body.endsWith(END_MARK)
  return { end, text: null, isTag: true, opens: selfClosing ? null : localName(body.match(NAME)[0]) }
}

function attributeSpans(tag) {
  const spans = []
  let at = 0
  while (at < tag.length && !SPACES.includes(tag[at])) at += 1
  while (at < tag.length) {
    at = skipSpace(tag, at)
    const nameStart = at
    while (at < tag.length && !NAME_ENDS.includes(tag[at])) at += 1
    const name = tag.slice(nameStart, at)
    if (name === '') {
      at += 1
      continue
    }
    at = skipSpace(tag, at)
    if (tag[at] !== ATTRIBUTE_MARK) continue
    at = skipSpace(tag, at + ATTRIBUTE_MARK.length)
    if (QUOTES.includes(tag[at])) {
      const closing = tag.indexOf(tag[at], at + 1)
      if (closing < 0) return spans
      spans.push({ name, start: at + 1, end: closing, isBare: false })
      at = closing + 1
      continue
    }
    const start = at
    while (at < tag.length && !SPACES.includes(tag[at]) && tag[at] !== TAG_CLOSE && !tag.startsWith(SELF_CLOSE, at)) at += 1
    spans.push({ name, start, end: at, isBare: true })
  }
  return spans
}

function hiddenAttributes(tag, secretOf) {
  let rewritten = ''
  let copied = 0
  for (const { name, start, end, isBare } of attributeSpans(tag)) {
    if (isNamespaceDeclaration(name)) continue
    const value = tag.slice(start, end)
    const hidden = secretOf(localName(name), value)
    if (hidden === value) continue
    rewritten += tag.slice(copied, start) + (isBare ? `"${hidden}"` : hidden)
    copied = end
  }
  return copied === 0 ? tag : rewritten + tag.slice(copied)
}

function scan(source, secretOf) {
  const open = []
  let rewritten = ''
  let copied = 0
  let at = 0
  const replace = (start, end, text) => {
    rewritten += source.slice(copied, start) + text
    copied = end
  }
  const redactText = (start, end, raw) => {
    const text = raw.trim()
    if (open.length === 0 || text === '') return
    const replaced = secretOf(open[open.length - 1], text)
    if (replaced !== text) replace(start, end, replaced)
  }
  while (at < source.length) {
    if (source[at] !== TAG_OPEN) {
      const next = source.indexOf(TAG_OPEN, at)
      const end = next < 0 ? source.length : next
      redactText(at, end, source.slice(at, end))
      at = end
      continue
    }
    const markup = readMarkup(source, at)
    if (markup === null) return { text: copied === 0 ? source : rewritten + source.slice(copied), ok: false }
    if (markup.text !== null) redactText(at, markup.end, markup.text)
    if (markup.comment !== undefined) {
      const inner = redactXmlText(markup.comment, secretOf).text
      if (inner !== markup.comment) replace(at, markup.end, `<!--${inner}-->`)
    }
    if (markup.isTag) {
      const tag = source.slice(at, markup.end)
      const edited = hiddenAttributes(tag, secretOf)
      if (edited !== tag) replace(at, markup.end, edited)
    }
    if (markup.opens) open.push(markup.opens)
    if (markup.closes) open.pop()
    at = markup.end
  }
  return { text: copied === 0 ? source : rewritten + source.slice(copied), ok: true }
}

export function redactXmlText(source, secretOf) {
  return source.trimStart().startsWith(TAG_OPEN) ? scan(source, secretOf) : { text: source, ok: false }
}
