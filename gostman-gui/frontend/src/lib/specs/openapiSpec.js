import { isPlainObject } from '../dataUtils'
import { webLimitMessageFor } from '../data/importLimits'
import { SPEC_TEXT } from './specText'

const SNIFF_LENGTH = 65536
const SPEC_KEYS = ['openapi', 'swagger']
const KEYS_PER_REQUEST = 200

const parsedObject = (text) => {
  try {
    return { root: JSON.parse(text) }
  } catch {
    return null
  }
}

const withoutQuotes = (key) => key.replaceAll('"', '').replaceAll("'", '')

const INDENTS = [' ', '\t']

const rootKeyOf = (line) => {
  const colon = line.indexOf(':')
  if (colon <= 0 || INDENTS.includes(line[0])) return ''
  return withoutQuotes(line.slice(0, colon).trim())
}

const hasSpecKey = (root) => isPlainObject(root) && SPEC_KEYS.some((key) => Object.hasOwn(root, key))

const namesSpecKey = (head) => SPEC_KEYS.some((key) => head.includes(`"${key}"`))

export const mayBeSpec = (text) => {
  const trimmed = text.trimStart()
  if (!trimmed.startsWith('{')) return text.split('\n').some((line) => SPEC_KEYS.includes(rootKeyOf(line)))
  const parsed = parsedObject(trimmed)
  return parsed ? hasSpecKey(parsed.root) : namesSpecKey(trimmed.slice(0, SNIFF_LENGTH))
}

const sourceOf = (input) => {
  if (input.text) return { text: input.text }
  if (input.url) return { url: input.url }
  if (input.path) return { path: input.path }
  return null
}

export const sourceLabel = (source) => source?.url || source?.path || ''

const chunk = (items, size) => Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size))

export function createSpecClient(backend) {
  const pageSize = backend.openapiPageSize

  async function ask(query) {
    const reply = await backend.openapi(query)
    if (reply.error) throw new Error(reply.error)
    return reply
  }

  async function readPages(source) {
    const pages = []
    let offset = 0
    do {
      const { collection } = await ask({ action: 'collection', source, offset, limit: pageSize })
      pages.push(collection)
      offset += pageSize
    } while (pageSize > 0 && offset < pages[0].total)
    return pages
  }

  async function read(source) {
    const oversized = webLimitMessageFor(source)
    if (oversized) return { success: false, error: oversized }
    try {
      const pages = await readPages(source)
      const [first] = pages
      return {
        success: true,
        label: SPEC_TEXT.label,
        requests: pages.flatMap((page) => page.requests),
        folders: first.folders,
        variables: first.variables,
        warnings: first.warnings,
        spec: { source: sourceOf(source), hash: first.hash, operations: pages.flatMap((page) => page.operations) },
      }
    } catch (error) {
      return { success: false, error: error.message }
    }
  }

  async function requestsFor(source, keys) {
    const pages = await Promise.all(chunk(keys, KEYS_PER_REQUEST).map(async (part) => (
      (await ask({ action: 'requests', source, keys: part })).collection
    )))
    return {
      requests: pages.flatMap((page) => page.requests),
      operations: pages.flatMap((page) => page.operations),
    }
  }

  return {
    read,
    requestsFor,
    summary: async (source) => (await ask({ action: 'summary', source })).summary,
    hash: async (source) => (await ask({ action: 'hash', source })).hash,
    operation: async (source, key) => (await ask({ action: 'operation', source, key })).detail,
    schema: async (source, name) => (await ask({ action: 'schema', source, name })).schema,
    text: async (source) => {
      if (typeof source?.text === 'string') return source.text
      const reply = await backend.diff({ old: {}, new: source })
      if (reply.error) throw new Error(reply.error)
      return reply.text
    },
    diff: async (oldSource, newSource) => {
      const reply = await backend.diff({ old: oldSource, new: newSource })
      if (reply.error) throw new Error(reply.error)
      return reply.report
    },
    lint: async (source) => {
      const reply = await backend.lint({ source, config: '' })
      if (reply.error) throw new Error(reply.error)
      return reply.report
    },
  }
}
