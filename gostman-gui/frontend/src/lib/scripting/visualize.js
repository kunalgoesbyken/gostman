import { MAX_VISUAL_CHARS } from './limits'

const OPEN = '{{'
const CLOSE = '}}'
const RAW_OPEN = '{{{'
const RAW_CLOSE = '}}}'
const BLOCK_PREFIX = '#'
const END_PREFIX = '/'
const COMMENT_PREFIX = '!'
const UNESCAPED_PREFIX = '&'
const ELSE = 'else'
const SELF = 'this'
const INDEX = '@index'
const KEY = '@key'
const DATA_PREFIX = '@'
const TRIM_MARK = '~'
const PATH_SEPARATOR = '.'
const BLOCKS = ['each', 'if', 'unless']
const UNSUPPORTED_PREFIXES = ['>', '^', '{', '(', '[', TRIM_MARK]

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }
const BIDI_CONTROLS = new Set([0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069])

const TABLE_TEMPLATE = [
  '<table><thead><tr>{{#each columns}}<th>{{this}}</th>{{/each}}</tr></thead>',
  '<tbody>{{#each rows}}<tr>{{#each cells}}<td>{{this}}</td>{{/each}}</tr>{{/each}}</tbody></table>',
].join('')

const escapeHtml = (text) => (
  Array.from(text, (character) => ESCAPES[character] ?? (BIDI_CONTROLS.has(character.codePointAt(0)) ? '' : character)).join('')
)

function tokenize(template) {
  const tokens = []
  let cursor = 0
  while (cursor < template.length) {
    const start = template.indexOf(OPEN, cursor)
    const raw = start >= 0 && template.startsWith(RAW_OPEN, start)
    const [open, close] = raw ? [RAW_OPEN, RAW_CLOSE] : [OPEN, CLOSE]
    const end = start < 0 ? -1 : template.indexOf(close, start + open.length)
    if (end < 0 && raw) throw new Error(`The template tag "${RAW_OPEN}" is never closed with "${RAW_CLOSE}".`)
    if (end < 0) {
      tokens.push({ text: template.slice(cursor) })
      break
    }
    if (start > cursor) tokens.push({ text: template.slice(cursor, start) })
    tokens.push({ tag: template.slice(start + open.length, end).trim(), raw })
    cursor = end + close.length
  }
  return tokens
}

const words = (text) => text.split(/\s+/)

const unsupported = (tag) => new Error(`The template tag "{{${tag}}}" is not supported. Templates support {{path}}, {{{path}}}, {{#each}}, {{#if}}, {{#unless}} and {{else}}.`)

const hasArguments = (path) => words(path).length > 1

function isSupportedPath(path) {
  const otherData = path.startsWith(DATA_PREFIX) && path !== INDEX && path !== KEY
  const otherSyntax = UNSUPPORTED_PREFIXES.some((prefix) => path.startsWith(prefix)) || path.endsWith(TRIM_MARK)
  return !otherData && !otherSyntax && !path.split(PATH_SEPARATOR).includes('')
}

function checkedPath(tag, path) {
  if (!isSupportedPath(path)) throw unsupported(tag)
  return path
}

const branchOf = (block) => block.inverse ?? block.children

function parse(tokens) {
  const root = { children: [] }
  const open = [root]
  for (const token of tokens) {
    const current = open[open.length - 1]
    const { tag } = token
    if (token.text !== undefined) {
      branchOf(current).push({ text: token.text })
    } else if (token.raw) {
      branchOf(current).push({ path: checkedPath(tag, tag), raw: true })
    } else if (tag.startsWith(COMMENT_PREFIX)) {
      continue
    } else if (tag.startsWith(BLOCK_PREFIX)) {
      const [name, ...args] = words(tag.slice(BLOCK_PREFIX.length).trim())
      if (!BLOCKS.includes(name)) throw new Error(`Unknown template block "${name}".`)
      if (args.length > 1) throw unsupported(tag)
      const block = { name, path: checkedPath(tag, args[0] ?? SELF), children: [] }
      branchOf(current).push(block)
      open.push(block)
    } else if (tag.startsWith(END_PREFIX)) {
      const name = tag.slice(END_PREFIX.length).trim()
      if (open.length === 1 || current.name !== name) throw new Error(`Unexpected {{/${name}}} in the template.`)
      open.pop()
    } else if (words(tag)[0] === ELSE && hasArguments(tag)) {
      throw unsupported(tag)
    } else if (tag === ELSE) {
      if (open.length === 1 || current.inverse) throw new Error('Unexpected {{else}} in the template.')
      current.inverse = []
    } else if (tag.startsWith(UNESCAPED_PREFIX)) {
      branchOf(current).push({ path: checkedPath(tag, tag.slice(UNESCAPED_PREFIX.length).trim()), raw: true })
    } else {
      branchOf(current).push({ path: checkedPath(tag, tag) })
    }
  }
  if (open.length > 1) throw new Error(`The template block "${open[open.length - 1].name}" is never closed.`)
  return root.children
}

const isOwn = (container, name) => container !== null && typeof container === 'object' && Object.hasOwn(container, name)

const frameValue = (frame, name) => {
  if (name === SELF) return frame.value
  if (name === INDEX) return frame.index
  return name === KEY ? frame.key : undefined
}

function lookup(frames, path) {
  const [head, ...rest] = path.split(PATH_SEPARATOR)
  const innermost = frames[frames.length - 1]
  const owner = [...frames].reverse().find((frame) => isOwn(frame.value, head))
  const start = frameValue(innermost, head) ?? (owner ? owner.value[head] : undefined)
  return rest.reduce((value, name) => (isOwn(value, name) ? value[name] : undefined), start)
}

function stringify(value) {
  if (value === undefined || value === null) return ''
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

const isPresent = (value) => (Array.isArray(value) ? value.length > 0 : Boolean(value))

const entriesOf = (value) => (Array.isArray(value) ? value.map((item, index) => [index, item]) : Object.entries(value || {}))

function emit(output, text) {
  output.size += text.length
  if (output.size > MAX_VISUAL_CHARS) throw new Error('The visualization is larger than the allowed size.')
  output.parts.push(text)
}

function render(nodes, frames, output) {
  for (const node of nodes) {
    if (node.text !== undefined) {
      emit(output, node.text)
    } else if (node.name === 'if' || node.name === 'unless') {
      const shown = isPresent(lookup(frames, node.path)) === (node.name === 'if')
      render(shown ? node.children : node.inverse ?? [], frames, output)
    } else if (node.name === 'each') {
      const entries = entriesOf(lookup(frames, node.path))
      if (entries.length === 0) render(node.inverse ?? [], frames, output)
      for (const [key, value] of entries) {
        render(node.children, [...frames, { value, index: Number(key), key }], output)
      }
    } else {
      const value = lookup(frames, node.path)
      if (value === undefined && hasArguments(node.path)) throw unsupported(node.path)
      const text = stringify(value)
      emit(output, node.raw ? text : escapeHtml(text))
    }
  }
}

function renderTemplate(template, data) {
  const output = { parts: [], size: 0 }
  render(parse(tokenize(String(template))), [{ value: data }], output)
  return output.parts.join('')
}

function tableData(rows) {
  const list = Array.isArray(rows) ? rows : []
  const columns = [...new Set(list.flatMap((row) => (row !== null && typeof row === 'object' ? Object.keys(row) : [])))]
  const cells = (row) => columns.map((column) => (row !== null && typeof row === 'object' ? row[column] : row))
  return { columns, rows: list.map((row) => ({ cells: cells(row) })) }
}

export function createVisualizer(capture) {
  const visualize = (template, data = {}) => capture(renderTemplate(template, data))
  visualize.table = (rows) => capture(renderTemplate(TABLE_TEMPLATE, tableData(rows)))
  return visualize
}
