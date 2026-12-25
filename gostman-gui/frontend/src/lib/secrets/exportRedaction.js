import { mapAuthSecrets } from '../auth/authSecrets'
import { clearToken } from '../auth/oauth'
import { JSON_INDENT, exactEntries, parseExact, stringifyExact } from '../json/exactJson'
import { stripJsonComments } from '../json/jsonc'
import { BODY_FORM, BODY_JSON, BODY_MULTIPART, BODY_SOAP, BODY_XML } from '../request/body'
import { isFileRow, parseRows, serializeRows } from '../request/rows'
import { USERINFO_END, splitUserinfo } from '../request/urlUserinfo'
import { isPlainObject } from '../dataUtils'
import { fallbackText } from '../variables/callNames'
import { PLACEHOLDER_CLOSE, PLACEHOLDER_OPEN, fillPlaceholders, placeholderNames } from '../variables/placeholders'
import { looksLikeCredential, withoutSecretValues } from './exportBlanking'
import { redactXmlText } from './exportXml'
import { isSensitiveName, nameWords } from './sensitiveNames'

const AMBIGUOUS_MEMBER = 'key'
const COLLECTION_OWNER = 'Collection'
const USERINFO_FIELD = 'password'
const USERINFO_SEPARATOR = ':'
const HELD_MARK = '\ue000'
const NAME_SEPARATOR = '_'
const NAME_CHARACTER = /[\p{L}\p{Nd}]+/gu
const LEADING_DIGIT = /^\p{Nd}/u
const LETTERS_ONLY = /^\p{L}*$/u

function constantName(...parts) {
  const name = (parts.join(NAME_SEPARATOR).toUpperCase().match(NAME_CHARACTER) ?? []).join(NAME_SEPARATOR)
  return name === '' || LEADING_DIGIT.test(name) ? `${NAME_SEPARATOR}${name}` : name
}

function isPlaceholder(value) {
  const trimmed = value.trim()
  const names = placeholderNames(trimmed)
  return names.length > 0 && LETTERS_ONLY.test(fillPlaceholders(trimmed, () => '').trim()) && names.every((name) => fallbackText(name) === '')
}

function createRedactor(usedNames) {
  const used = new Set(usedNames.map((name) => name.toUpperCase()))
  const byValue = new Map()
  const names = []
  let owner = ''

  function freeName(field) {
    const name = constantName(field)
    if (!used.has(name)) return name
    const base = constantName(owner, field)
    let candidate = base
    for (let attempt = 2; used.has(candidate); attempt += 1) candidate = `${base}${NAME_SEPARATOR}${attempt}`
    return candidate
  }

  function placeholder(field, value) {
    const key = JSON.stringify([constantName(field), value])
    if (!byValue.has(key)) {
      const name = freeName(field)
      used.add(name)
      byValue.set(key, name)
      names.push(name)
    }
    return `${PLACEHOLDER_OPEN}${byValue.get(key)}${PLACEHOLDER_CLOSE}`
  }

  return {
    names,
    ownedBy: (name) => {
      owner = name
    },
    value: (field, value) => (typeof value !== 'string' || value === '' || isPlaceholder(value) ? value : placeholder(field, value)),
  }
}

function redactRows(source, redactor) {
  if (typeof source !== 'string') return source
  let changed = false
  const rows = parseRows(source).map((row) => {
    if (isFileRow(row) || typeof row.value !== 'string' || !isSensitiveName(row.key)) return row
    const value = redactor.value(row.key, row.value)
    changed = changed || value !== row.value
    return { ...row, value }
  })
  return changed ? serializeRows(rows) : source
}

function redactQuery(address, redactor) {
  if (typeof address !== 'string') return address
  const queryAt = address.indexOf('?')
  if (queryAt < 0) return address
  const afterQuery = address.slice(queryAt + 1)
  const fragmentAt = afterQuery.indexOf('#')
  const query = fragmentAt < 0 ? afterQuery : afterQuery.slice(0, fragmentAt)
  const fragment = fragmentAt < 0 ? '' : afterQuery.slice(fragmentAt)
  const pairs = query.split('&').map((pair) => {
    const equalsAt = pair.indexOf('=')
    if (equalsAt < 0) return pair
    const name = pair.slice(0, equalsAt)
    return isSensitiveName(name) ? `${name}=${redactor.value(name, pair.slice(equalsAt + 1))}` : pair
  })
  return `${address.slice(0, queryAt)}?${pairs.join('&')}${fragment}`
}

function redactUserinfo(address, redactor) {
  const parts = typeof address === 'string' ? splitUserinfo(address) : null
  if (parts === null) return address
  const { head, userinfo, tail } = parts
  const separatorAt = userinfo.indexOf(USERINFO_SEPARATOR)
  const user = separatorAt < 0 ? '' : userinfo.slice(0, separatorAt + USERINFO_SEPARATOR.length)
  const secret = separatorAt < 0 ? userinfo : userinfo.slice(separatorAt + USERINFO_SEPARATOR.length)
  return `${head}${user}${redactor.value(USERINFO_FIELD, secret)}${USERINFO_END}${tail}`
}

function quotePlaceholders(source) {
  const held = new Map()
  let quoted = ''
  let inString = false
  let at = 0
  while (at < source.length) {
    const char = source[at]
    const close = source.indexOf(PLACEHOLDER_CLOSE, at)
    if (inString && char === '\\') {
      quoted += source.slice(at, at + 2)
      at += 2
    } else if (!inString && source.startsWith(PLACEHOLDER_OPEN, at) && close >= 0) {
      const mark = `"${HELD_MARK}${held.size}${HELD_MARK}"`
      held.set(mark, source.slice(at, close + PLACEHOLDER_CLOSE.length))
      quoted += mark
      at = close + PLACEHOLDER_CLOSE.length
    } else {
      if (char === '"') inString = !inString
      quoted += char
      at += 1
    }
  }
  return { quoted, restore: (text) => Array.from(held).reduce((result, [mark, original]) => result.split(mark).join(original), text) }
}

function tryParse(text) {
  try {
    return parseExact(text)
  } catch {
    return null
  }
}

function readJson(source) {
  const direct = tryParse(source)
  if (direct !== null) return { document: direct, restore: (text) => text }
  const { quoted, restore } = quotePlaceholders(stripJsonComments(source))
  return { document: tryParse(quoted), restore }
}

const isSecretName = (name) => isSensitiveName(name) && name.toLowerCase() !== AMBIGUOUS_MEMBER

const isSecretMember = (name, value, hinted) => (
  isSensitiveName(name) && (hinted || name.toLowerCase() !== AMBIGUOUS_MEMBER || looksLikeCredential(value))
)

function redactTree(node, hinted, replace) {
  if (Array.isArray(node)) return node.map((member) => redactTree(member, hinted, replace)).includes(true)
  if (!isPlainObject(node)) return false
  const near = hinted || exactEntries(node).some(([name]) => isSecretName(name))
  let changed = false
  for (const [name, member] of exactEntries(node)) {
    if (typeof member === 'string' && member !== '' && isSecretMember(name, member, near)) {
      node[name] = replace(name, member)
      changed = true
    } else if (redactTree(member, hinted || isSecretName(name), replace)) changed = true
  }
  return changed
}

function redactJson(source, redactor) {
  if (typeof source !== 'string' || source.trim() === '') return source
  const { document, restore } = readJson(source)
  const unlessHeld = (name, value) => (value.startsWith(HELD_MARK) ? value : redactor.value(name, value))
  return document !== null && redactTree(document, false, unlessHeld) ? restore(stringifyExact(document, JSON_INDENT)) : source
}

function redactXml(source, redactor) {
  if (typeof source !== 'string') return source
  return redactXmlText(source, (name, text) => {
    const member = { [name]: text }
    redactTree(member, false, redactor.value)
    return member[name]
  })
}

function redactExamples(source, redactor) {
  const examples = typeof source === 'string' && source !== '' ? tryParse(source) : null
  if (!Array.isArray(examples)) return source
  let changed = false
  for (const example of examples.filter(isPlainObject)) {
    for (const header of Array.isArray(example.headers) ? example.headers.filter(isPlainObject) : []) {
      if (typeof header.value !== 'string' || !isSensitiveName(header.key)) continue
      const value = redactor.value(header.key, header.value)
      changed = changed || value !== header.value
      header.value = value
    }
    if (typeof example.body === 'string' && example.body !== '') {
      const body = redactJson(example.body, redactor)
      changed = changed || body !== example.body
      example.body = body
    }
  }
  return changed ? stringifyExact(examples) : source
}

function redactAuth(auth, redactor) {
  if (!isPlainObject(auth)) return auth
  const withoutTokens = isPlainObject(auth.oauth2) ? { ...auth, oauth2: clearToken(auth.oauth2) } : auth
  const replaced = mapAuthSecrets(withoutTokens, (path, value) => redactor.value(constantName(...nameWords(path)), value))
  return isPlainObject(replaced.oauth2) ? { ...replaced, oauth2: { ...replaced.oauth2, params: redactRows(replaced.oauth2.params, redactor) } } : replaced
}

function redactSettings(settings, redactor) {
  return isPlainObject(settings) ? { ...settings, auth: redactAuth(settings.auth, redactor), headers: redactRows(settings.headers, redactor) } : settings
}

function redactBody(request, redactor) {
  if (request.bodyType === BODY_FORM || request.bodyType === BODY_MULTIPART) return redactRows(request.body, redactor)
  if (request.bodyType === BODY_JSON) return redactJson(request.body, redactor)
  if (request.bodyType === BODY_XML || request.bodyType === BODY_SOAP) return redactXml(request.body, redactor)
  return request.body
}

function redactRequest(request, redactor) {
  redactor.ownedBy(request.name)
  return {
    ...request,
    auth: redactAuth(request.auth, redactor),
    headers: redactRows(request.headers, redactor),
    queryParams: redactRows(request.queryParams, redactor),
    vars: redactRows(request.vars, redactor),
    url: redactQuery(redactUserinfo(request.url, redactor), redactor),
    body: redactBody(request, redactor),
    graphqlVariables: redactJson(request.graphqlVariables, redactor),
    examples: redactExamples(request.examples, redactor),
  }
}

function redactFolder(folder, redactor, blanked) {
  redactor.ownedBy(folder.name)
  const variables = tryParse(folder.variables ?? '')
  const cleared = isPlainObject(variables) ? withoutSecretValues(variables) : null
  cleared?.blanked.forEach((name) => blanked.add(name))
  return { ...redactSettings(folder, redactor), ...(cleared?.blanked.length > 0 && { variables: stringifyExact(cleared.values) }) }
}

export function withoutExportSecrets({ requests, folders, settings, variables }) {
  const variableNames = [...Object.keys(variables || {}), ...folders.flatMap((folder) => Object.keys(tryParse(folder.variables ?? '') ?? {}))]
  const redactor = createRedactor(variableNames)
  const blanked = new Set()
  const redactedRequests = requests.map((request) => redactRequest(request, redactor))
  const redactedFolders = folders.map((folder) => redactFolder(folder, redactor, blanked))
  redactor.ownedBy(COLLECTION_OWNER)
  const cleared = withoutSecretValues(variables || {})
  cleared.blanked.forEach((name) => blanked.add(name))
  return {
    collection: {
      requests: redactedRequests,
      folders: redactedFolders,
      settings: redactSettings(settings, redactor),
      variables: { ...cleared.values, ...Object.fromEntries(redactor.names.map((name) => [name, ''])) },
    },
    placeholders: redactor.names,
    blanked: [...blanked],
  }
}
