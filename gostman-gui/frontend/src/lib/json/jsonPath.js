import { JSONPath } from 'jsonpath-plus'
import { JSON_PATH_TEXT } from '../request/checksText'

const SafeScript = JSONPath.prototype.safeVm.Script
const BLOCKED_NAMES = new Set(['constructor', 'prototype', 'call', 'apply', 'bind'])
const INTERNAL_PREFIX = '__'
const MEMBER = 'MemberExpression'
const LITERAL = 'Literal'

const isBlocked = (name) => name.startsWith(INTERNAL_PREFIX) || BLOCKED_NAMES.has(name)

function memberName(node) {
  if (!node.computed) return node.property.name
  return node.property.type === LITERAL ? String(node.property.value) : ''
}

function guard(node) {
  if (Array.isArray(node)) {
    node.forEach(guard)
    return
  }
  if (node === null || typeof node !== 'object') return
  if (node.type === MEMBER) {
    const name = memberName(node)
    if (name === '' || isBlocked(name)) throw new Error(JSON_PATH_TEXT.blocked(name))
  }
  Object.values(node).forEach(guard)
}

class GuardedScript extends SafeScript {
  constructor(expression) {
    super(expression)
    guard(this.ast)
  }

  runInNewContext(context) {
    return super.runInNewContext(context)
  }
}

const LIBRARY_PREFIX = 'jsonPath: '

const withoutLibraryPrefix = (message) => (message.startsWith(LIBRARY_PREFIX) ? message.slice(LIBRARY_PREFIX.length) : message)

export function queryPointers(path, json) {
  try {
    return JSONPath({ path, json, wrap: true, resultType: 'pointer', eval: GuardedScript })
  } catch (error) {
    throw new Error(withoutLibraryPrefix(String(error?.message ?? error)))
  }
}

export function queryJson(path, json) {
  try {
    return JSONPath({ path, json, wrap: false, eval: GuardedScript })
  } catch (error) {
    throw new Error(withoutLibraryPrefix(String(error?.message ?? error)))
  }
}
