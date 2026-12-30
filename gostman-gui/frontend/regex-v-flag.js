import { readFile } from 'node:fs/promises'
import { parseAst } from 'vite'

const V_FLAG = 'v'
const U_FLAG = 'u'
const CASE_FLAG = 'i'
const SOURCE_FILE = /\.[cm]?js$/
const NAMES_V_FLAG = /\/[dgimsuvy]*v[dgimsuvy]*(?![\w$])|["'][dgimsuvy]*v[dgimsuvy]*["']/
const ESCAPED = /\\./gs
const V_ONLY_SET = /\[[^\]]*(?:\[|&&|--)/

function reasonToRefuse(pattern, flags) {
  if (flags.includes(CASE_FLAG)) return 'the i flag, which folds case differently under v'
  if (V_ONLY_SET.test(pattern.replace(ESCAPED, ''))) return 'a nested class or a set operator'
  try {
    new RegExp(pattern, flags.replace(V_FLAG, U_FLAG))
  } catch (error) {
    return `syntax the u flag rejects (${error.message})`
  }
  return ''
}

function refuse(id, what, reason) {
  throw new Error(`${id}: ${what} cannot become a u flag expression: ${reason}`)
}

function isDynamicVFlag(node) {
  if (node.type !== 'NewExpression' && node.type !== 'CallExpression') return false
  if (node.callee.type !== 'Identifier' || node.callee.name !== 'RegExp') return false
  const flags = node.arguments[1]
  return flags?.type === 'Literal' && typeof flags.value === 'string' && flags.value.includes(V_FLAG)
}

function visit(root, onNode) {
  const pending = [root]
  while (pending.length > 0) {
    const value = pending.pop()
    if (Array.isArray(value)) {
      for (const item of value) pending.push(item)
    } else if (value !== null && typeof value === 'object') {
      onNode(value)
      for (const member of Object.values(value)) pending.push(member)
    }
  }
}

function regexVFlagToU(code, id) {
  if (!NAMES_V_FLAG.test(code)) return null
  const edits = []
  visit(parseAst(code), (node) => {
    if (isDynamicVFlag(node)) refuse(id, 'new RegExp with a v flag', 'its pattern is only known at run time')
    const regex = node.type === 'Literal' ? node.regex : undefined
    if (!regex?.flags.includes(V_FLAG)) return
    const { pattern, flags } = regex
    const reason = reasonToRefuse(pattern, flags)
    if (reason) refuse(id, `/${pattern}/${flags}`, reason)
    edits.push({ start: node.start, end: node.end, text: `/${pattern}/${flags.replace(V_FLAG, U_FLAG)}` })
  })
  if (edits.length === 0) return null
  return edits.sort((first, second) => second.start - first.start).reduce((text, edit) => text.slice(0, edit.start) + edit.text + text.slice(edit.end), code)
}

export const regexVFlagEsbuild = {
  name: 'regex-v-flag',
  setup(build) {
    build.onLoad({ filter: SOURCE_FILE }, async ({ path }) => {
      const rewritten = regexVFlagToU(await readFile(path, 'utf8'), path)
      return rewritten === null ? undefined : { contents: rewritten, loader: 'js' }
    })
  },
}

export const regexVFlag = () => ({
  name: 'regex-v-flag',
  enforce: 'pre',
  config: () => ({ optimizeDeps: { esbuildOptions: { plugins: [regexVFlagEsbuild] } } }),
  transform(code, id) {
    const path = id.split('?', 1)[0]
    if (!SOURCE_FILE.test(path)) return null
    const rewritten = regexVFlagToU(code, path)
    return rewritten === null ? null : { code: rewritten, map: null }
  },
})
