const TAG_OPEN = '<'
const TAG_CLOSE = '>'
const END_MARK = '/'
const DECLARATION_MARK = '!'
const PREFIX_SEPARATOR = ':'
const QUOTES = ['"', "'"]
const WHITESPACE = /\s/
const NAME = /^[^\s/>]+/
const SPANS = [
  { open: '<!--', close: '-->', isText: false },
  { open: '<![CDATA[', close: ']]>', isText: true },
  { open: '<?', close: '?>', isText: false },
]

const localName = (name) => name.slice(name.indexOf(PREFIX_SEPARATOR) + 1)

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
  for (const { open, close, isText } of SPANS) {
    if (!source.startsWith(open, at)) continue
    const closeAt = source.indexOf(close, at + open.length)
    return closeAt < 0 ? null : { end: closeAt + close.length, text: isText ? source.slice(at + open.length, closeAt) : null }
  }
  const end = tagEnd(source, at + 1)
  const body = end < 0 ? '' : source.slice(at + 1, end - 1)
  if (end < 0 || body === '' || WHITESPACE.test(body[0])) return null
  if (body.startsWith(DECLARATION_MARK)) return { end, text: null }
  if (body.startsWith(END_MARK)) return { end, text: null, closes: true }
  const selfClosing = body.endsWith(END_MARK)
  return { end, text: null, opens: selfClosing ? null : localName(body.match(NAME)[0]) }
}

export function redactXmlText(source, secretOf) {
  const open = []
  let rewritten = ''
  let copied = 0
  let at = 0
  const redactText = (start, end, raw) => {
    const text = raw.trim()
    if (open.length === 0 || text === '') return
    const replaced = secretOf(open[open.length - 1], text)
    if (replaced === text) return
    rewritten += source.slice(copied, start) + replaced
    copied = end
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
    if (markup === null) break
    if (markup.text !== null) redactText(at, markup.end, markup.text)
    if (markup.opens) open.push(markup.opens)
    if (markup.closes) open.pop()
    at = markup.end
  }
  return copied === 0 ? source : rewritten + source.slice(copied)
}
