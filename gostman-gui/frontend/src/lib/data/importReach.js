import { isPlainObject } from '../dataUtils'
import { isLocalCommand } from '../mcp/mcp'
import { isBlankScope, lineageOf, normalizeScopeSettings } from '../request/inheritance'
import { parseRows } from '../request/rows'
import { collectionIdOf, joinedEnvironment } from '../variables/environmentScope'
import { fillPlaceholders, placeholderSources, PLACEHOLDER_OPEN } from '../variables/placeholders'
import { mergeVariables, missingFrom, parseVariables } from '../variables/variableMerge'
import { folderChain, resolveLayers, scopeLayers } from '../variables/variableScopes'
import { appliedPlan } from './importMatch'
import { SCHEME_SEPARATOR } from '../webAddress'

const TOP = ''
const NEVER_SENT = new Set(['id', 'name', 'description', 'notes', 'tags', 'examples', 'assertions', 'folderId', 'timestamp', 'sortOrder'])

const namesIn = (text) => {
  const parsed = parseVariables(text || '')
  return isPlainObject(parsed) ? Object.keys(parsed) : []
}

const hasPlaceholder = (text) => text.includes(PLACEHOLDER_OPEN)

const rowNames = (request) => parseRows(request.vars).map((row) => row.key.trim())

const sentText = (source) => JSON.stringify(source, (field, value) => (NEVER_SENT.has(field) ? undefined : value))

const textsOf = (state) => [
  state.collectionVariables,
  JSON.stringify(state.sessionVariables),
  sentText(state.collectionSettings),
  ...state.environments.map((environment) => environment.variables),
  ...state.globalEnvironments.map((environment) => environment.variables),
  ...state.folders.flatMap((folder) => [folder.variables, folder.collectionVariables, folder.headers, JSON.stringify(folder.auth)]),
  ...state.requests.map(sentText),
]

export function reachOf(state) {
  const everywhere = new Set([
    ...namesIn(state.collectionVariables),
    ...state.environments.flatMap((environment) => namesIn(environment.variables)),
    ...state.globalEnvironments.flatMap((environment) => namesIn(environment.variables)),
    ...Object.keys(state.sessionVariables || {}),
    ...textsOf(state).flatMap((text) => (typeof text === 'string' ? placeholderSources(text) : [])),
  ])
  const foldersNames = (folders) => folders.flatMap((folder) => [...namesIn(folder.variables), ...namesIn(folder.collectionVariables)])
  const children = Map.groupBy(state.folders, (folder) => folder.parentId || TOP)
  const requestsIn = Map.groupBy(state.requests, (request) => request.folderId || TOP)
  const below = (folderId) => {
    const found = []
    const visited = new Set()
    const visit = (id) => {
      if (visited.has(id)) return
      visited.add(id)
      found.push(id)
      for (const folder of children.get(id) ?? []) visit(folder.id)
    }
    visit(folderId)
    return found
  }
  const cache = new Map()
  const aroundOf = (folderId) => {
    const ids = below(folderId)
    const requests = ids.flatMap((id) => requestsIn.get(id) ?? [])
    const inside = new Set(ids)
    const folders = [...folderChain(state.folders, folderId), ...state.folders.filter((folder) => inside.has(folder.id))]
    return new Set([...foldersNames(folders), ...requests.flatMap(rowNames)])
  }
  const everything = () => new Set([...foldersNames(state.folders), ...state.requests.flatMap(rowNames)])
  return {
    isTaken: (folderId, name) => {
      if (everywhere.has(name)) return true
      if (!cache.has(folderId)) cache.set(folderId, folderId === TOP ? everything() : aroundOf(folderId))
      return cache.get(folderId).has(name)
    },
    namesOf: (request) => new Set(resolveLayers(scopeLayers(state, request)).keys()),
    addressChanges: (request, next) => hostAt(state, next) !== hostAt(state, request),
  }
}

function parsedHost(text) {
  try {
    const { protocol, host } = new URL(text)
    return host ? `${protocol}//${host}` : ''
  } catch {
    return ''
  }
}

function rawHost(text) {
  const start = text.indexOf(SCHEME_SEPARATOR)
  const rest = start < 0 ? text : text.slice(start + 3)
  const stops = ['/', '?', '#'].map((mark) => rest.indexOf(mark)).filter((index) => index >= 0)
  return rest.slice(0, stops.length > 0 ? Math.min(...stops) : rest.length)
}

const hostFrom = (text) => parsedHost(text) || rawHost(text)

function hostAt(state, request) {
  const url = hasPlaceholder(request.url) ? resolvedText(state, request, request.url) : request.url
  return isLocalCommand({ ...request, url }) ? url : hostFrom(url)
}

function joinedList(existing, incoming, folders, isScoped) {
  const list = [...existing]
  for (const candidate of incoming ?? []) {
    if (!isPlainObject(candidate) || typeof candidate.variables !== 'string') continue
    const folderId = isScoped && typeof candidate.folderId === 'string' ? candidate.folderId : TOP
    const joined = joinedEnvironment(list, { name: candidate.name, folderId }, folders)
    if (!joined) list.push(candidate)
    else {
      const merged = mergeVariables(joined.variables, candidate.variables)
      if (merged !== null) list[list.indexOf(joined)] = { ...joined, variables: merged }
    }
  }
  return list
}

function stateAfter(state, chosen, rest) {
  const patches = new Map(chosen.flatMap((plan) => plan.patches).map(({ id, patch }) => [id, patch]))
  const replaced = new Map(chosen.flatMap((plan) => plan.replacements).map(({ next }) => [next.id, next]))
  const folders = [...state.folders.map((folder) => (patches.has(folder.id) ? { ...folder, ...patches.get(folder.id) } : folder)), ...chosen.flatMap((plan) => plan.created)]
  const additions = isPlainObject(rest.variables) ? rest.variables : {}
  const environments = joinedList(state.environments, rest.environments, folders, true)
  const globalEnvironments = joinedList(state.globalEnvironments, rest.globals, folders, false)
  const current = parseVariables(state.collectionVariables || '')
  const added = isPlainObject(current) ? missingFrom(current, additions) : {}
  return {
    ...state,
    folders,
    requests: [...state.requests.map((request) => replaced.get(request.id) ?? request), ...chosen.flatMap((plan) => plan.additions)],
    collectionVariables: Object.keys(added).length > 0 ? JSON.stringify({ ...current, ...added }, null, 2) : state.collectionVariables,
    collectionSettings: isBlankScope(state.collectionSettings) && rest.settings ? normalizeScopeSettings(rest.settings) : state.collectionSettings,
    environments,
    globalEnvironments,
    activeEnvironmentId: state.activeEnvironmentId || (state.environments.length === 0 ? environments[0]?.id : ''),
    activeGlobalEnvironmentId: state.activeGlobalEnvironmentId || (state.globalEnvironments.length === 0 ? globalEnvironments[0]?.id : ''),
  }
}

function resolvedText(state, request, text) {
  const resolved = resolveLayers(scopeLayers(state, request))
  return fillPlaceholders(text, (name) => resolved.get(name)?.value)
}

export function outcomeShifts(state, plans, rest) {
  const chosen = plans.map((plan) => appliedPlan(plan, false))
  const after = stateAfter(state, chosen, rest)
  const replaced = new Map(chosen.flatMap((plan) => plan.replacements).map(({ next }) => [next.id, next]))
  return state.requests.some((request) => {
    const next = replaced.get(request.id) ?? request
    const text = `${sentText(next)}${sentText(lineageOf(state, next.folderId).map(({ settings }) => settings))}`
    return hasPlaceholder(text) && resolvedText(state, next, text) !== resolvedText(after, next, text)
  })
}

export function newHostsOf(state, plans, choices) {
  const found = plans.map(() => new Set())
  const before = new Map()
  const hostBefore = (request) => {
    if (!before.has(request.id)) before.set(request.id, hostAt(state, request))
    return before.get(request.id)
  }
  const rootOf = (folderId) => collectionIdOf(state.folders, folderId)
  const byCollection = Map.groupBy(state.requests, (request) => rootOf(request.folderId))
  const planOf = new Map(plans.map((plan, index) => [plan.candidate, index]))
  for (const { includeHeld, rest } of choices) {
    const chosen = plans.map((plan) => appliedPlan(plan, includeHeld))
    const after = stateAfter(state, chosen, rest)
    const replaced = new Map(chosen.flatMap((plan) => plan.replacements).map(({ next }) => [next.id, next]))
    const note = (request, index) => {
      const host = hostAt(after, request)
      if (host !== '') found[index].add(host)
    }
    for (const request of state.requests) {
      const next = replaced.get(request.id) ?? request
      if (next === request && !hasPlaceholder(request.url)) continue
      if (hostAt(after, next) !== hostBefore(request)) note(next, planOf.get(rootOf(request.folderId)) ?? 0)
    }
    chosen.forEach((plan, index) => {
      if (plan.additions.length === 0) return
      const used = new Set((byCollection.get(plan.candidate) ?? []).map(hostBefore))
      for (const request of plan.additions) {
        if (!used.has(hostAt(after, request))) note(request, index)
      }
    })
  }
  return found.map((hosts) => [...hosts].sort())
}
