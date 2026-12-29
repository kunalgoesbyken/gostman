import { mapAuthSecrets, secretPlaceholder } from '../auth/authSecrets'
import { clearToken } from '../auth/oauth'
import { exactEntries, parseExact } from '../json/exactJson'
import { stripJsonComments } from '../json/jsonc'
import { BODY_BINARY, BODY_FORM, BODY_HEX, BODY_JSON, BODY_MULTIPART, BODY_NONE, BODY_SOAP, BODY_XML, resolveBodyType } from '../request/body'
import { isBinaryExample } from '../request/examples'
import { GRAPHQL_METHOD } from '../request/request'
import { isFileRow, parseRows, serializeRows } from '../request/rows'
import { USERINFO_END, splitUserinfo } from '../request/urlUserinfo'
import { isPlainObject } from '../dataUtils'
import { PLACEHOLDER_CLOSE, PLACEHOLDER_OPEN, fillPlaceholders } from '../variables/placeholders'
import { hasCredentialPrefix } from './credentialLook'
import { isPlaceholder, looksLikeCredential, withoutSecretValues } from './exportBlanking'
import { byCodePoint, goJsonText } from './goJson'
import { redactGraphqlText } from './exportGraphql'
import { redactXmlText } from './exportXml'
import { ROOT_TRAIL, intoMember, isSecretName, memberLabel } from './secretTrail'
import { isSecretHeader, isSensitiveName } from './sensitiveNames'

const SHAPE_JSON = 'json'
const SHAPE_XML = 'xml'
const SHAPE_PAIRS = 'pairs'
const SHAPE_ORDER = [SHAPE_JSON, SHAPE_XML, SHAPE_PAIRS]
const MEDIA_JSON = 'json'
const MEDIA_XML = 'xml'
const MEDIA_PAIRS = 'x-www-form-urlencoded'
const PAIR_JOIN = '&'
const PAIR_ASSIGN = '='
const PAIR_NAME_BREAKS = '"{}()<>'
const WORD = /[\p{L}\p{Nd}_-]+/gu
const COLLECTION_OWNER = 'Collection'
const USERINFO_FIELD = 'password'
const USERNAME_FIELD = 'USERNAME'
const USERNAME_AUTH_TYPES = ['basic', 'digest', 'ntlm']
const USERINFO_SEPARATOR = ':'
const HELD_MARK = '\ue000'
const NAME_SEPARATOR = '_'
const NAME_CHARACTER = /[\p{L}\p{Nd}]+/gu
const LEADING_DIGIT = /^\p{Nd}/u

function constantName(...parts) {
  const name = (parts.join(NAME_SEPARATOR).toUpperCase().match(NAME_CHARACTER) ?? []).join(NAME_SEPARATOR)
  return name === '' || LEADING_DIGIT.test(name) ? `${NAME_SEPARATOR}${name}` : name
}

function mentionsCredential(text) {
  const written = fillPlaceholders(text, () => ' ')
  return looksLikeCredential(written) || (written.match(WORD) ?? []).some(isSensitiveName)
}

function createRedactor(usedNames) {
  const used = new Set(usedNames.map((name) => name.toUpperCase()))
  const byValue = new Map()
  const names = []
  const unchecked = []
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
    unchecked,
    ownedBy: (name) => {
      owner = name
    },
    flag: (source) => {
      if (mentionsCredential(source) && !unchecked.includes(owner)) unchecked.push(owner)
    },
    value: (field, value) => (typeof value !== 'string' || value === '' || isPlaceholder(value) ? value : placeholder(field, value)),
  }
}

function redactRows(source, redactor, isSecret) {
  if (typeof source !== 'string') return source
  let changed = false
  const rows = parseRows(source).map((row) => {
    if (isFileRow(row) || typeof row.value !== 'string' || !isSecret(row.key)) return row
    const value = redactor.value(row.key, row.value)
    changed = changed || value !== row.value
    return { ...row, value }
  })
  return changed ? serializeRows(rows) : source
}

function redactPairs(query, redactor) {
  return query.split(PAIR_JOIN).map((pair) => {
    const equalsAt = pair.indexOf(PAIR_ASSIGN)
    if (equalsAt < 0) return pair
    const name = pair.slice(0, equalsAt)
    return isSensitiveName(name) ? `${name}${PAIR_ASSIGN}${redactor.value(name, pair.slice(equalsAt + PAIR_ASSIGN.length))}` : pair
  }).join(PAIR_JOIN)
}

function redactQuery(address, redactor) {
  if (typeof address !== 'string') return address
  const queryAt = address.indexOf('?')
  if (queryAt < 0) return address
  const afterQuery = address.slice(queryAt + 1)
  const fragmentAt = afterQuery.indexOf('#')
  const query = fragmentAt < 0 ? afterQuery : afterQuery.slice(0, fragmentAt)
  const fragment = fragmentAt < 0 ? '' : afterQuery.slice(fragmentAt)
  return `${address.slice(0, queryAt)}?${redactPairs(query, redactor)}${fragment}`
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

function redactTree(node, trail, replace) {
  if (Array.isArray(node)) {
    return node.map((member, index) => {
      const label = typeof member === 'string' && member !== '' ? memberLabel(trail, '', member, false) : null
      if (label === null) return redactTree(member, trail, replace)
      node[index] = replace(label, member)
      return true
    }).includes(true)
  }
  if (!isPlainObject(node)) return false
  const near = exactEntries(node).some(([name]) => isSecretName(name))
  let changed = false
  for (const [name, member] of exactEntries(node).sort(([first], [second]) => byCodePoint(first, second))) {
    const label = typeof member === 'string' && member !== '' ? memberLabel(trail, name, member, near) : null
    if (label !== null) {
      node[name] = replace(label, member)
      changed = true
    } else if (redactTree(member, intoMember(trail, name), replace)) changed = true
  }
  return changed
}

function redactJson(source, redactor) {
  if (typeof source !== 'string' || source.trim() === '') return { text: source, ok: true }
  const { document, restore } = readJson(source)
  if (document === null) return { text: source, ok: false }
  const unlessHeld = (name, value) => (value.startsWith(HELD_MARK) ? value : redactor.value(name, value))
  return { text: redactTree(document, ROOT_TRAIL, unlessHeld) ? restore(goJsonText(document)) : source, ok: true }
}

function redactXml(source, redactor) {
  return redactXmlText(source, (name, text) => {
    const member = { [name]: text }
    redactTree(member, ROOT_TRAIL, redactor.value)
    return member[name]
  })
}

function isPair(pair) {
  const assignAt = pair.indexOf(PAIR_ASSIGN)
  return assignAt > 0 && ![...pair.slice(0, assignAt)].some((char) => PAIR_NAME_BREAKS.includes(char))
}

function redactEncoded(source, redactor) {
  const core = source.trim()
  const isPairs = core !== '' && !/\s/u.test(core) && core.split(PAIR_JOIN).every(isPair)
  return isPairs ? { text: source.replace(core, () => redactPairs(core, redactor)), ok: true } : { text: source, ok: false }
}

const SHAPES = { [SHAPE_JSON]: redactJson, [SHAPE_XML]: redactXml, [SHAPE_PAIRS]: redactEncoded }

function shapeOfMedia(mediaType) {
  const lowered = String(mediaType ?? '').toLowerCase()
  if (lowered.includes(MEDIA_JSON)) return SHAPE_JSON
  if (lowered.includes(MEDIA_XML)) return SHAPE_XML
  return lowered.includes(MEDIA_PAIRS) ? SHAPE_PAIRS : null
}

function shapeOfBodyType(bodyType) {
  if (bodyType === BODY_JSON) return SHAPE_JSON
  return bodyType === BODY_XML || bodyType === BODY_SOAP ? SHAPE_XML : null
}

function redactDocument(source, preferred, redactor) {
  let partial = source
  for (const shape of [preferred, ...SHAPE_ORDER.filter((candidate) => candidate !== preferred)]) {
    const result = shape === null ? { text: source, ok: false } : SHAPES[shape](source, redactor)
    if (result.ok) return result
    if (partial === source) partial = result.text
  }
  return { text: partial, ok: false }
}

function redactText(source, preferred, redactor) {
  if (typeof source !== 'string' || source.trim() === '') return source
  const { text, ok } = redactDocument(source, preferred, redactor)
  if (!ok) redactor.flag(text)
  return text
}

function redactGraphql(source, redactor) {
  if (typeof source !== 'string' || source.trim() === '') return source
  const { text, ok } = redactGraphqlText(source, redactor.value)
  if (!ok) redactor.flag(text)
  return text
}

function redactGraphqlBody(source, redactor) {
  if (typeof source !== 'string' || source.trim() === '') return source
  for (const shape of [SHAPE_JSON, SHAPE_XML]) {
    const result = SHAPES[shape](source, redactor)
    if (result.ok) return result.text
  }
  return redactGraphql(source, redactor)
}

function redactExamples(source, redactor) {
  const examples = typeof source === 'string' && source !== '' ? tryParse(source) : null
  if (!Array.isArray(examples)) return source
  let changed = false
  for (const example of examples.filter(isPlainObject)) {
    for (const header of Array.isArray(example.headers) ? example.headers.filter(isPlainObject) : []) {
      if (typeof header.value !== 'string' || !isSecretHeader(header.key)) continue
      const value = redactor.value(header.key, header.value)
      changed = changed || value !== header.value
      header.value = value
    }
    if (typeof example.body === 'string' && example.body !== '' && !isBinaryExample(example)) {
      const body = redactText(example.body, shapeOfMedia(example.contentType), redactor)
      changed = changed || body !== example.body
      example.body = body
    }
  }
  return changed ? goJsonText(examples) : source
}

const namesCredential = (auth) => USERNAME_AUTH_TYPES.includes(auth.type) && Boolean(auth.username) && (!auth.password || hasCredentialPrefix(auth.username))

function redactAuth(auth, redactor) {
  if (!isPlainObject(auth)) return auth
  const withoutTokens = isPlainObject(auth.oauth2) ? { ...auth, oauth2: clearToken(auth.oauth2) } : auth
  const named = namesCredential(auth) ? { ...withoutTokens, username: redactor.value(USERNAME_FIELD, auth.username) } : withoutTokens
  const replaced = mapAuthSecrets(named, (path, value) => redactor.value(secretPlaceholder(path), value))
  return isPlainObject(replaced.oauth2) ? { ...replaced, oauth2: { ...replaced.oauth2, params: redactRows(replaced.oauth2.params, redactor, isSensitiveName) } } : replaced
}

function redactSettings(settings, redactor) {
  return isPlainObject(settings) ? { ...settings, auth: redactAuth(settings.auth, redactor), headers: redactRows(settings.headers, redactor, isSecretHeader) } : settings
}

function redactBody(request, redactor) {
  const bodyType = resolveBodyType(request.bodyType, request.body ?? '')
  if (bodyType === BODY_FORM || bodyType === BODY_MULTIPART) return redactRows(request.body, redactor, isSensitiveName)
  if ([BODY_NONE, BODY_BINARY, BODY_HEX].includes(bodyType)) return request.body
  return redactText(request.body, shapeOfBodyType(bodyType), redactor)
}

function redactRequest(request, redactor) {
  redactor.ownedBy(request.name)
  return {
    ...request,
    auth: redactAuth(request.auth, redactor),
    headers: redactRows(request.headers, redactor, isSecretHeader),
    queryParams: redactRows(request.queryParams, redactor, isSensitiveName),
    vars: redactRows(request.vars, redactor, isSensitiveName),
    url: redactQuery(redactUserinfo(request.url, redactor), redactor),
    ...(request.method === GRAPHQL_METHOD ? { graphqlQuery: redactGraphql(request.graphqlQuery, redactor), body: redactGraphqlBody(request.body, redactor) } : { body: redactBody(request, redactor) }),
    graphqlVariables: redactText(request.graphqlVariables, SHAPE_JSON, redactor),
    examples: redactExamples(request.examples, redactor),
  }
}

function clearedList(source, marks, blanked) {
  const values = typeof source === 'string' && source.trim() !== '' ? tryParse(source) : null
  if (!isPlainObject(values)) return source
  const cleared = withoutSecretValues(values, marks)
  cleared.blanked.forEach((name) => blanked.add(name))
  return cleared.blanked.length > 0 ? goJsonText(cleared.values) : source
}

function redactFolder(folder, redactor, blanked) {
  redactor.ownedBy(folder.name)
  const marks = folder.collectionVariablesMeta
  return {
    ...redactSettings(folder, redactor),
    ...(folder.variables !== undefined && { variables: clearedList(folder.variables, marks, blanked) }),
    ...(folder.collectionVariables !== undefined && { collectionVariables: clearedList(folder.collectionVariables, marks, blanked) }),
  }
}

const namesIn = (text) => {
  const values = typeof text === 'string' ? tryParse(text) : null
  return isPlainObject(values) ? Object.keys(values) : []
}

export function withoutExportSecrets({ requests, folders, settings, variables, environments = [], collectionVariables }) {
  const variableNames = [...Object.keys(variables || {}), ...environments.flatMap((environment) => namesIn(environment.variables)), ...folders.flatMap((folder) => namesIn(folder.variables))]
  const redactor = createRedactor(variableNames)
  const blanked = new Set()
  const redactedRequests = requests.map((request) => redactRequest(request, redactor))
  const redactedFolders = folders.map((folder) => redactFolder(folder, redactor, blanked))
  redactor.ownedBy(COLLECTION_OWNER)
  const cleared = withoutSecretValues(variables || {}, collectionVariables?.meta)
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
    unchecked: redactor.unchecked,
  }
}
