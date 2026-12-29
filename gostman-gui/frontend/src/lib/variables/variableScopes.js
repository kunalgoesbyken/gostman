import { isPlainObject, parseJSON } from '../dataUtils'
import { JSON_INDENT, exactEntries, exactObject, plainValue, stringifyExact } from '../json/exactJson'
import { placeholderNames, placeholderSources } from './placeholders'
import { declaredValues, isDeclared, sentText } from './requestVariables'
import { isSentRow, parseRows } from '../request/rows'
import { connectionDirectory } from '../secrets/secretOrigins'
import { isSensitiveName } from '../secrets/sensitiveNames'
import { environmentChain, resolveChain } from './environmentChain'
import { detailsOf, markOf } from './variableDetails'
import { chosenEnvironment, variableHolders } from './environmentScope'
import { parseExactVariables } from './variableMerge'
import { promptTarget } from './callNames'
import { PROCESS_PREFIX, PROMPT_PREFIX, isPromptName } from './variableNames'

import { SCOPE_COLLECTION, SCOPE_ENVIRONMENT, SCOPE_FOLDER, SCOPE_GLOBAL, SCOPE_REQUEST, SCOPE_SESSION } from '../scripting/scopes'

export { SCOPE_COLLECTION, SCOPE_GLOBAL }

export const isSecretEntry = (name, entry) => entry.secret === true || isSensitiveName(name)

export const asText = (value) => (value !== null && typeof value === 'object' ? stringifyExact(value) : String(value))

const parseObject = (text) => {
  const parsed = parseJSON(text || '{}', null)
  return isPlainObject(parsed) ? parsed : {}
}

const variableEntries = (text) => {
  const parsed = parseExactVariables(text || '{}')
  return isPlainObject(parsed) ? exactEntries(parsed) : []
}

const setEntries = (text) => variableEntries(text).filter(([, value]) => value !== null)

const findById = (environments, id) => (id ? environments.find((environment) => environment.id === id) : undefined)

export function environmentEntries(environment) {
  const meta = parseObject(environment.meta)
  return setEntries(environment.variables)
    .map(([name, value]) => ({
      name,
      value,
      secret: markOf(meta, name)?.secret === true,
      enabled: markOf(meta, name)?.enabled !== false,
      ref: markOf(meta, name)?.ref,
      ...detailsOf(markOf(meta, name)),
    }))
}

export function inheritedEntries(chain, ownRows) {
  const own = new Set(ownRows.filter((row) => row.enabled).map((row) => row.name))
  const inherited = new Map()
  for (const link of chain.slice(0, -1)) {
    for (const entry of environmentEntries(link)) {
      if (entry.enabled) inherited.set(entry.name, { ...entry, from: link.name })
    }
  }
  return Array.from(inherited.values()).filter((entry) => !own.has(entry.name))
}

export function withEntries(environment, entries) {
  const variables = new Map()
  const meta = Object.create(null)
  for (const entry of entries) {
    const { name, value, secret, enabled, ref } = entry
    if (name.trim() === '') continue
    variables.set(name, value)
    const mark = { ...(secret && { secret: true }), ...(!enabled && { enabled: false }), ...(ref && { ref }), ...detailsOf(entry) }
    if (Object.keys(mark).length > 0) meta[name] = mark
  }
  return { ...environment, variables: stringifyExact(exactObject(variables), JSON_INDENT), meta: JSON.stringify(meta) }
}

export const secretNamesOf = (meta) => Object.entries(parseObject(meta)).filter(([, mark]) => mark?.secret === true).map(([name]) => name)

export function withSecretMarks(meta, incoming, names) {
  const marked = secretNamesOf(incoming).filter((name) => names.includes(name))
  if (marked.length === 0) return meta
  const current = parseObject(meta)
  return JSON.stringify({ ...current, ...Object.fromEntries(marked.map((name) => [name, { ...current[name], secret: true }])) })
}

export const listWithoutSecrets = (variables, meta) => withoutSecretValues([{ variables, meta }])[0].variables

export const foldersWithoutSecrets = (folders) => folders.map((folder) => (
  typeof folder.collectionVariables === 'string' && folder.collectionVariablesMeta
    ? { ...folder, collectionVariables: listWithoutSecrets(folder.collectionVariables, folder.collectionVariablesMeta) }
    : folder
))

export function withoutSecretValues(environments) {
  return environments.map((environment) => {
    const secrets = environmentEntries(environment).filter((entry) => entry.secret).map((entry) => entry.name)
    if (secrets.length === 0) return environment
    const kept = exactObject(variableEntries(environment.variables).filter(([name]) => !secrets.includes(name)))
    return { ...environment, variables: stringifyExact(kept, JSON_INDENT) }
  })
}

const referenceEntry = (entry, referenced) => (
  entry.ref ? { ...entry, secret: true, value: referenced[entry.name] ?? '', unresolved: !Object.hasOwn(referenced, entry.name) } : entry
)

const environmentLayers = (source, environments, environment, referenced, folders) => (
  environmentChain(environments, environment, folders).map((link) => ({
    source,
    ...(link !== environment && { owner: link.name }),
    entries: environmentEntries(link).filter((entry) => entry.enabled).map((entry) => referenceEntry(entry, referenced)),
  }))
)

const emptyLayer = (source) => ({ source, entries: [] })

const objectLayer = (source, text) => ({
  source,
  entries: setEntries(text).map(([name, value]) => ({ name, value })),
})

const listLayer = (source, variables, meta) => ({
  source,
  entries: environmentEntries({ variables, meta }).filter((entry) => entry.enabled),
})

const rowEntries = (rows) => rows.filter(isSentRow).map((row) => ({ name: row.key, value: sentText(row), row }))

const rowsLayer = (rows) => ({ source: 'request', entries: rowEntries(rows) })

const givenLayer = (rows, names) => ({ source: 'session', entries: rowEntries(rows.filter((row) => names.includes(row.key))) })

export const checkValues = (resolved) => new Map(Array.from(resolved, ([name, { value, unresolved }]) => [name, unresolved ? undefined : value]))

const winningLayers = (layers) => {
  const winners = new Map()
  layers.forEach((layer, index) => layer.entries.forEach(({ name }) => winners.set(name, index)))
  return winners
}

function withDeclaredTypes(layers) {
  const rows = layers.flatMap((layer) => layer.entries.flatMap((entry) => (entry.row ? [entry.row] : [])))
  if (!rows.some(isDeclared)) return layers
  const declared = declaredValues(rows, checkValues(resolveLayers(layers)))
  const winners = winningLayers(layers)
  const typed = (entry, index) => (
    Object.hasOwn(declared, entry.name) && winners.get(entry.name) === index
      ? { ...entry, text: entry.text ?? asText(entry.value), value: declared[entry.name] }
      : entry
  )
  return layers.map((layer, index) => ({ ...layer, entries: layer.entries.map((entry) => typed(entry, index)) }))
}

export const dotEnvEntries = (dotEnv) => (
  Object.entries(dotEnv).map(([name, value]) => ({ name: PROCESS_PREFIX + name, value, secret: true, enabled: true }))
)

export const sessionEntries = (values) => (
  Object.entries(values || {}).map(([name, value]) => ({ name, value, secret: true, enabled: true }))
)

const sessionLayer = (values) => ({ source: 'session', entries: sessionEntries(values) })

const processEnvValues = (state) => ({ ...(state.isRestricted ? {} : state.processEnv?.values), ...state.dotEnv })

const dotEnvLayer = (state) => ({ source: 'process', entries: dotEnvEntries(processEnvValues(state)) })

export function folderChain(folders, folderId) {
  const chain = []
  for (let current = findById(folders, folderId); current && !chain.includes(current); current = findById(folders, current.parentId)) {
    chain.unshift(current)
  }
  return chain
}

function folderLayers(folders, folderId) {
  return folderChain(folders, folderId).map((folder) => objectLayer('folder', folder.variables))
}

const SCOPE_KEYS = ['isRestricted', 'globalEnvironments', 'activeGlobalEnvironmentId', 'environments', 'environmentChoices', 'activeEnvironmentId', 'folders', 'dotEnv', 'processEnv', 'collectionVariables', 'collectionVariablesMeta', 'sessionVariables']

export const scopeState = (state) => Object.fromEntries(SCOPE_KEYS.map((key) => [key, state[key]]))

const activeEnvironments = (state, request) => ({
  activeGlobal: state.isRestricted ? undefined : findById(state.globalEnvironments, state.activeGlobalEnvironmentId),
  activeEnvironment: chosenEnvironment(state, request?.folderId || '', request?.givenEnvironmentId),
})

export function environmentProblem(state, request) {
  const { activeGlobal, activeEnvironment } = activeEnvironments(state, request)
  const global = activeGlobal && resolveChain(state.globalEnvironments, activeGlobal).problem
  return global || (activeEnvironment && resolveChain(state.environments, activeEnvironment, state.folders).problem) || null
}

export function scopeLayers(state, request, referenced = {}) {
  const { activeGlobal, activeEnvironment } = activeEnvironments(state, request)
  const rows = parseRows(request?.vars)
  return withDeclaredTypes([
    dotEnvLayer(state),
    ...(activeGlobal ? environmentLayers('global', state.globalEnvironments, activeGlobal, referenced) : [emptyLayer('global')]),
    listLayer('collection', state.collectionVariables, state.collectionVariablesMeta),
    ...variableHolders(state.folders, request?.folderId).map((folder) => ({ ...listLayer('collection', folder.collectionVariables, folder.collectionVariablesMeta), owner: folder.name })),
    ...(activeEnvironment ? environmentLayers('environment', state.environments, activeEnvironment, referenced, state.folders) : [emptyLayer('environment')]),
    ...folderLayers(state.folders, request?.folderId),
    rowsLayer(rows),
    sessionLayer(state.sessionVariables),
    ...(request?.flowGiven ? [sessionLayer(request.flowGiven)] : []),
    ...(Array.isArray(request?.formGiven) ? [givenLayer(rows, request.formGiven)] : []),
    ...(request?.promptGiven ? [promptLayer(request.promptGiven)] : []),
  ])
}

export function resolveLayers(layers) {
  const resolved = new Map()
  for (const layer of layers) {
    for (const { name, value, text, secret, ref, unresolved, description, type, choices, required } of layer.entries) {
      resolved.set(name, { value: text ?? asText(value), typed: plainValue(value), secret: secret === true, source: layer.source, owner: layer.owner, ref, unresolved: unresolved === true, description, type, choices, required })
    }
  }
  return resolved
}

const scriptValues = (resolved) => (
  Object.fromEntries(Array.from(resolved).filter(([name]) => !isPromptName(name)).map(([name, { typed }]) => [name, typed]))
)

const SCRIPT_SCOPES = { global: SCOPE_GLOBAL, collection: SCOPE_COLLECTION, environment: SCOPE_ENVIRONMENT, folder: SCOPE_FOLDER, request: SCOPE_REQUEST, session: SCOPE_SESSION }

export function scriptLayers(layers) {
  const groups = []
  for (const layer of layers) {
    const scope = SCRIPT_SCOPES[layer.source] ?? ''
    if (groups.at(-1)?.scope === scope) groups.at(-1).layers.push(layer)
    else groups.push({ scope, layers: [layer] })
  }
  return groups.map(({ scope, layers: grouped }) => ({ scope, values: scriptValues(resolveLayers(grouped)) }))
}

export const variableText = (resolved) => (
  JSON.stringify(Object.fromEntries(Array.from(resolved, ([name, { value }]) => [name, value])))
)

export const exportableVariables = (resolved) => (
  Object.fromEntries(Array.from(resolved).filter(([, { secret }]) => !secret).map(([name, { value }]) => [name, value]))
)

export function variableMap(resolved, connections = null) {
  const map = new Map(Array.from(resolved, ([name, { value }]) => [name, value]))
  map.details = resolved
  map.connections = connections && connectionDirectory(connections)
  return map
}

function collectStrings(value, found) {
  if (typeof value === 'string') found.push(value)
  else if (value !== null && typeof value === 'object') Object.values(value).forEach((item) => collectStrings(item, found))
  return found
}

export function promptNames(request) {
  const names = new Set()
  for (const text of collectStrings(request, [])) {
    for (const name of placeholderNames(text).filter(isPromptName)) names.add(promptTarget(name))
  }
  return Array.from(names).filter((name) => name !== '')
}

const promptLayer = (answers) => ({
  source: 'request',
  entries: Object.entries(answers).map(([name, value]) => ({ name: PROMPT_PREFIX + name, value })),
})

const withoutPromptPrefix = (name) => (name.startsWith(PROMPT_PREFIX) ? name.slice(PROMPT_PREFIX.length).trim() : name)

export const usedVariableNames = (value) => new Set(collectStrings(value, []).flatMap(placeholderSources).map(withoutPromptPrefix))

export function referenceTargets(state, request, used) {
  const resolved = resolveLayers(scopeLayers(state, request))
  const isWanted = ([name, { ref }]) => ref && (!used || used.has(name))
  return Object.fromEntries(Array.from(resolved).filter(isWanted).map(([name, { ref }]) => [name, ref]))
}
