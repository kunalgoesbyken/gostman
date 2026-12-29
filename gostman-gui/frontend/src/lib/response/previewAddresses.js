import { webUrl } from '../webAddress'

const PRELOADED_IMAGE = 'link[rel~="preload" i][as="image" i]'
const ADDRESS_ELEMENTS = `img, source, input[type="image" i], video[poster], ${PRELOADED_IMAGE}, image, feImage, [background], [style], style, base[href]`
const ADDRESS_ATTRIBUTES = new Map([
  ['img', ['src']],
  ['source', ['src']],
  ['input', ['src']],
  ['video', ['poster']],
  ['link', ['href']],
  ['image', ['href', 'xlink:href']],
  ['feImage', ['href', 'xlink:href']],
])
const IMAGE_SET_ATTRIBUTES = ['srcset', 'imagesrcset']
const BACKGROUND_ATTRIBUTE = 'background'
const STYLE_ATTRIBUTE = 'style'
const STYLE_ELEMENT = 'style'
const BASE_ELEMENT = 'base'
const URL_FUNCTION = 'url'
const IMAGE_SET_FUNCTIONS = ['image-set', '-webkit-image-set']
const MAX_CODE_POINT = 0x10ffff
const REPLACEMENT_CHARACTER = '\uFFFD'
const SELF_CONTAINED = /^(?:https?:\/\/|data:)/i
const OUTER_SPACE = /^[ \t\n\f\r]+|[ \t\n\f\r]+$/g
const CSS_ESCAPE = /\\(?:([0-9a-fA-F]{1,6})[ \t\n\f\r]?|([^\n]))/g
const IDENTIFIER_CHARACTER = /[\w-]/

const isSpace = (character) => character === ' ' || character === '\t' || character === '\n' || character === '\f' || character === '\r'

function resolvedAddress(reference, base) {
  const text = reference.replace(OUTER_SPACE, '')
  if (text === '' || SELF_CONTAINED.test(text)) return text
  try {
    return new URL(text, base ?? undefined).href
  } catch {
    return ''
  }
}

function resolvedImageSet(set, base) {
  const candidates = []
  let at = 0
  while (at < set.length) {
    while (at < set.length && (isSpace(set[at]) || set[at] === ',')) at += 1
    if (at >= set.length) break
    const start = at
    while (at < set.length && !isSpace(set[at])) at += 1
    let address = set.slice(start, at)
    let descriptors = ''
    if (address.endsWith(',')) {
      let end = address.length
      while (address[end - 1] === ',') end -= 1
      address = address.slice(0, end)
    } else {
      const from = at
      let isInParentheses = false
      while (at < set.length && (set[at] !== ',' || isInParentheses)) {
        if (set[at] === '(') isInParentheses = true
        else if (set[at] === ')') isInParentheses = false
        at += 1
      }
      descriptors = set.slice(from, at).replace(OUTER_SPACE, '')
    }
    const resolved = resolvedAddress(address, base)
    if (resolved !== '') candidates.push(descriptors ? `${resolved} ${descriptors}` : resolved)
  }
  return candidates.join(', ')
}

const codePointText = (hex) => {
  const code = parseInt(hex, 16)
  return code === 0 || code > MAX_CODE_POINT || (code >= 0xd800 && code <= 0xdfff) ? REPLACEMENT_CHARACTER : String.fromCodePoint(code)
}

const unescaped = (text) => text.replace(CSS_ESCAPE, (_, hex, literal) => (hex ? codePointText(hex) : literal))

const FRAGMENT_START = '#'

function resolvedStyleAddress(reference, base) {
  const text = reference.replace(OUTER_SPACE, '')
  return text.startsWith(FRAGMENT_START) ? text : resolvedAddress(text, base)
}

const quoted = (text) => `"${text.replace(/["\\]/g, '\\$&').replace(/\n/g, '\\a ').replace(/</g, '\\3c ')}"`

function endOfString(css, start) {
  let at = start + 1
  while (at < css.length && css[at] !== css[start] && css[at] !== '\n') at += css[at] === '\\' ? 2 : 1
  return Math.min(css[at] === css[start] ? at + 1 : at, css.length)
}

function endOfUrlToken(css, start) {
  let at = start
  while (at < css.length && css[at] !== ')') at += css[at] === '\\' ? 2 : 1
  return Math.min(at, css.length)
}

function functionNameBefore(css, parenthesis) {
  let start = parenthesis
  while (start > 0 && IDENTIFIER_CHARACTER.test(css[start - 1])) start -= 1
  return css.slice(start, parenthesis).toLowerCase()
}

const startsWithString = (css, from) => {
  let at = from
  while (at < css.length && isSpace(css[at])) at += 1
  return css[at] === '"' || css[at] === "'"
}

function resolvedStyle(css, base) {
  const functions = []
  let result = ''
  let copied = 0
  let at = 0
  const replace = (from, to, text) => {
    result += css.slice(copied, from) + text
    copied = to
  }
  while (at < css.length) {
    const character = css[at]
    if (character === '/' && css[at + 1] === '*') {
      const end = css.indexOf('*/', at + 2)
      at = end === -1 ? css.length : end + 2
    } else if (character === '"' || character === "'") {
      const end = endOfString(css, at)
      const owner = functions.at(-1)
      if (owner === URL_FUNCTION || IMAGE_SET_FUNCTIONS.includes(owner)) {
        const closed = css[end - 1] === character && end - at > 1
        replace(at, end, quoted(resolvedStyleAddress(unescaped(css.slice(at + 1, closed ? end - 1 : end)), base)))
      }
      at = end
    } else if (character === '(') {
      const name = functionNameBefore(css, at)
      if (name === URL_FUNCTION && !startsWithString(css, at + 1)) {
        const end = endOfUrlToken(css, at + 1)
        replace(at - name.length, Math.min(end + 1, css.length), `url(${quoted(resolvedStyleAddress(unescaped(css.slice(at + 1, end)), base))})`)
        at = end + 1
      } else {
        functions.push(name)
        at += 1
      }
    } else if (character === ')') {
      functions.pop()
      at += 1
    } else {
      at += character === '\\' ? 2 : 1
    }
  }
  return result + css.slice(copied)
}

function setAddress(element, name, base) {
  const reference = element.getAttribute(name)
  if (reference === null) return
  const address = resolvedAddress(reference, base)
  if (address === '') element.removeAttribute(name)
  else element.setAttribute(name, address)
}

function resolveElement(element, base) {
  const addressNames = ADDRESS_ATTRIBUTES.get(element.localName)
  for (const name of element.getAttributeNames()) {
    if (name === STYLE_ATTRIBUTE) element.setAttribute(name, resolvedStyle(element.getAttribute(name), base))
    else if (IMAGE_SET_ATTRIBUTES.includes(name)) element.setAttribute(name, resolvedImageSet(element.getAttribute(name), base))
    else if (name === BACKGROUND_ATTRIBUTE || addressNames?.includes(name)) setAddress(element, name, base)
  }
  if (element.localName === STYLE_ELEMENT) element.textContent = resolvedStyle(element.textContent, base)
}

function documentBase(elements, page) {
  const authored = elements.find((element) => element.localName === BASE_ELEMENT)
  return (authored && webUrl(resolvedAddress(authored.getAttribute('href'), page))) || page
}

export function resolvePreviewAddresses(parsed, responseAddress) {
  const elements = [...parsed.querySelectorAll(ADDRESS_ELEMENTS)]
  const base = documentBase(elements, webUrl(responseAddress))
  elements.forEach((element) => resolveElement(element, base))
  return elements.length > 0
}
