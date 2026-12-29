import { ROOT_ID, buildCollectionTree, foldersIn, requestsIn } from '../tree/collectionTree'
import { ORDER_STEP, cleanOrder } from '../tree/sortOrder'
import { foldCase } from '../request/tags'
import { compactRequest, normalizeRequest } from '../request/request'
import { EMPTY_PAIRS, PAIR_FIELDS } from '../request/requestChanges'
import { normalizeFolder, normalizeScopeSettings } from '../request/inheritance'
import { parseRows } from '../request/rows'
import { hashText } from '../specs/specSync'
import { isPlainObject } from '../dataUtils'
import { marksFor, mergeVariables, missingFrom, parseVariables } from '../variables/variableMerge'
import { isScoped, joinedEnvironment, offeredEnvironments } from '../variables/environmentScope'
import { isLink, linkTarget } from '../request/links'
import { mapSteps } from '../flows/model'
import { REIMPORT_TEXT } from './importText'

const TOP = ''
const OUTSIDE_CONTENT = new Set(['id', 'folderId', 'sortOrder', 'timestamp', 'examples'])
const SAFE_FOLDER_FIELDS = ['description', 'assertions', 'notes']
const HELD_FOLDER_FIELDS = { headers: 'headers', auth: 'auth', preScript: 'scripts', postScript: 'scripts' }
const VARIABLE_FIELDS = ['variables', 'collectionVariables']
const HELD_REQUEST_FIELDS = { preScript: 'scripts', postScript: 'scripts', auth: 'auth' }

const longHash = (text) => `${hashText(text)}${hashText(`\u0001${text}`)}`

const withoutEmptyPairs = (request) => Object.fromEntries(Object.entries(request).map(([field, value]) => [field, PAIR_FIELDS.includes(field) && EMPTY_PAIRS.includes(value) ? '' : value]))

export function contentHash(request) {
  const content = Object.entries(withoutEmptyPairs(normalizeRequest(request))).filter(([field]) => !OUTSIDE_CONTENT.has(field))
  return longHash(JSON.stringify(compactRequest(Object.fromEntries(content))))
}

const PASS_KEYS = [
  ({ path, request }) => JSON.stringify([path, request.method, request.name]),
  ({ path, request }) => JSON.stringify([path, request.method, request.url]),
  ({ request }) => JSON.stringify([request.method, request.name, request.url]),
]

const nameKey = (name) => foldCase(name.trim())

function withKeys(items) {
  const seen = new Map()
  return items.map((item) => {
    const place = JSON.stringify([item.path, item.request.method, item.request.name])
    const ordinal = seen.get(place) ?? 0
    seen.set(place, ordinal + 1)
    return { ...item, key: longHash(JSON.stringify([place, ordinal])) }
  })
}

function requestsUnder(tree, rootId) {
  const items = []
  const visited = new Set()
  const visit = (folderId, path) => {
    if (visited.has(folderId)) return
    visited.add(folderId)
    for (const request of requestsIn(tree, folderId)) items.push({ request, path })
    if (folderId === TOP) return
    for (const folder of foldersIn(tree, folderId)) visit(folder.id, [...path, folder.name])
  }
  visit(rootId, [])
  return withKeys(items)
}

function foldersUnder(tree, rootId) {
  const items = []
  const visited = new Set([rootId])
  const visit = (parentId) => {
    for (const folder of foldersIn(tree, parentId)) {
      if (visited.has(folder.id)) continue
      visited.add(folder.id)
      items.push(folder)
      visit(folder.id)
    }
  }
  if (rootId !== TOP) visit(rootId)
  return items
}

export function pairRequests(localItems, incomingItems) {
  const pairs = []
  let rest = localItems
  let left = incomingItems
  for (const keyOf of PASS_KEYS) {
    const pool = new Map()
    for (const item of rest) {
      const key = keyOf(item)
      const queue = pool.get(key)
      if (queue) queue.push(item)
      else pool.set(key, [item])
    }
    const taken = new Set()
    const unmatched = []
    for (const item of left) {
      const local = pool.get(keyOf(item))?.shift()
      if (local) {
        pairs.push({ local, incoming: item })
        taken.add(local)
      } else unmatched.push(item)
    }
    rest = rest.filter((item) => !taken.has(item))
    left = unmatched
  }
  return { pairs, notInFile: rest, added: left }
}

function appender(local) {
  const tops = new Map()
  const raise = (parentId, order) => tops.set(parentId, Math.max(tops.get(parentId) ?? 0, cleanOrder(order)))
  for (const folder of local.folders) raise(folder.parentId || ROOT_ID, folder.sortOrder)
  for (const request of local.requests) raise(request.folderId || ROOT_ID, request.sortOrder)
  return (parentId) => {
    const next = (tops.get(parentId) ?? 0) + ORDER_STEP
    tops.set(parentId, next)
    return next
  }
}

const blankFolder = normalizeFolder({ id: '', name: '' })

const isBlankField = (field, value) => JSON.stringify(value) === JSON.stringify(blankFolder[field])

const only = (variables, names) => Object.fromEntries(Object.entries(variables).filter(([name]) => names.includes(name)))

function variableChange(local, incoming, field, isTaken) {
  const current = typeof local[field] === 'string' ? local[field] : ''
  const additions = parseVariables(incoming[field])
  const existing = parseVariables(current)
  if (!isPlainObject(additions) || !isPlainObject(existing)) return null
  const names = Object.keys(missingFrom(existing, additions))
  const shadows = names.filter((name) => isTaken(local.id, name))
  const safeNames = names.filter((name) => !shadows.includes(name))
  return {
    names,
    safeNames,
    shadows,
    safe: safeNames.length > 0 ? mergeVariables(current, JSON.stringify(only(additions, safeNames))) : null,
    all: shadows.length > 0 ? mergeVariables(current, incoming[field]) : null,
  }
}

const withMarks = (local, incoming, names) => {
  const marks = marksFor(incoming.collectionVariablesMeta, names)
  return marks === '{}' ? null : mergeVariables(local.collectionVariablesMeta ?? '', marks)
}

function folderChangeOf(local, incoming, isTaken) {
  const patch = {}
  const held = {}
  const fields = new Set()
  const heldFields = new Set()
  const shadows = []
  const fillable = (field) => isBlankField(field, local[field]) && !isBlankField(field, incoming[field])
  for (const field of SAFE_FOLDER_FIELDS.filter(fillable)) {
    patch[field] = incoming[field]
    fields.add(field)
  }
  for (const [field, label] of Object.entries(HELD_FOLDER_FIELDS)) {
    if (!fillable(field)) continue
    held[field] = incoming[field]
    heldFields.add(label)
  }
  for (const field of VARIABLE_FIELDS) {
    const change = typeof incoming[field] === 'string' ? variableChange(local, incoming, field, isTaken) : null
    if (!change) continue
    if (change.safe !== null) {
      patch[field] = change.safe
      fields.add('variables')
    }
    if (change.all !== null) {
      held[field] = change.all
      heldFields.add('variables')
      shadows.push(...change.shadows)
    }
    if (field === 'collectionVariables') {
      const safeMarks = withMarks(local, incoming, change.safeNames)
      const allMarks = withMarks(local, incoming, change.names)
      if (safeMarks !== null) patch.collectionVariablesMeta = safeMarks
      if (change.all !== null && allMarks !== null) held.collectionVariablesMeta = allMarks
    }
  }
  if (fields.size + heldFields.size === 0) return null
  return { id: local.id, patch, held, fields: [...fields], heldFields: [...heldFields], shadows }
}

function matchedFolders(localTree, local, incoming, place, isTaken) {
  const idOf = new Map([[incoming.id, local.id]])
  const pathOf = new Map()
  const used = new Set()
  const created = []
  const changes = []
  const match = (folder, localFolder, path) => {
    used.add(localFolder.id)
    idOf.set(folder.id, localFolder.id)
    pathOf.set(folder.id, path)
    const change = folderChangeOf(localFolder, folder, isTaken)
    if (change) changes.push({ ...change, name: path.join(' / ') })
  }
  if (incoming.folder) match(incoming.folder, local.folder, [incoming.folder.name])
  for (const folder of incoming.descendants) {
    const parentId = idOf.get(folder.parentId) ?? local.id
    const path = [...(pathOf.get(folder.parentId) ?? []), folder.name]
    const sibling = foldersIn(localTree, parentId).find((candidate) => !used.has(candidate.id) && candidate.name === folder.name)
    if (sibling) match(folder, sibling, path)
    else {
      idOf.set(folder.id, folder.id)
      pathOf.set(folder.id, path)
      created.push({ ...folder, parentId, sortOrder: place(parentId) })
    }
  }
  return { idOf, created, changes }
}

const rowsByName = (json) => new Map(parseRows(json).map((row) => [row.key.trim(), JSON.stringify(row)]))

const changedVariables = (before, after) => {
  const first = rowsByName(before)
  const second = rowsByName(after)
  return [...new Set([...first.keys(), ...second.keys()])].filter((name) => first.get(name) !== second.get(name))
}

const changesActive = (local, incoming, reach) => {
  const before = normalizeRequest(local)
  const after = normalizeRequest(incoming)
  const known = changedVariables(before.vars, after.vars).some((name) => reach.namesOf(local).has(name))
  const flags = {
    variables: known,
    headers: JSON.stringify(parseRows(before.headers)) !== JSON.stringify(parseRows(after.headers)),
    address: reach.addressChanges(local, incoming),
  }
  return [...new Set(Object.values(HELD_REQUEST_FIELDS)), ...Object.keys(flags)].filter((label) => (
    label in flags
      ? flags[label]
      : Object.keys(HELD_REQUEST_FIELDS).some((field) => HELD_REQUEST_FIELDS[field] === label && JSON.stringify(before[field]) !== JSON.stringify(after[field]))
  ))
}

function decide({ local, incoming }, { base, isEdited }) {
  const localHash = contentHash(local.request)
  const incomingHash = contentHash(incoming.request)
  if (localHash === incomingHash) return { kind: 'unchanged', hash: incomingHash }
  if (base === undefined) return { kind: 'differs' }
  if (isEdited(local.request) || localHash !== base) return incomingHash === base ? { kind: 'keptYours', hash: base } : { kind: 'conflict', hash: incomingHash }
  return { kind: 'replaced', hash: incomingHash }
}

const TALLY = ['added', 'replaced', 'heldRequests', 'unchanged', 'keptYours', 'conflicts', 'differs', 'notInFile', 'deleted']

const resolvedVia = (request, targets) => (isLink(request) ? linkTarget(request, targets).request ?? request : request)

function planGroup({ group, candidate, found, localIdOf, incomingTree, localTree, baseline, isEdited, reach, place, newId }) {
  const { idOf, created, changes } = matchedFolders(
    localTree,
    candidate,
    { id: group.root, folder: group.folder, descendants: foldersUnder(incomingTree, group.root) },
    place,
    reach.isTaken,
  )
  const mapped = (item) => (isLink(item.request) ? { ...item, request: { ...item.request, linkedTo: localIdOf.get(item.request.linkedTo) ?? item.request.linkedTo } } : item)
  const pairs = found.pairs.map((pair) => ({ ...pair, incoming: mapped(pair.incoming) }))
  const added = found.added.map(mapped)
  const { notInFile } = found
  const targets = new Map([...group.requests, ...candidate.requests].map(({ request }) => [request.id, request]))
  const next = new Map(Object.entries(baseline))
  const counts = Object.fromEntries(TALLY.map((field) => [field, 0]))
  const replacements = []
  const heldReplacements = []
  const additions = []
  const owners = []
  const requestIds = new Map()
  const localKeyOf = new Map(candidate.requests.map((item) => [item.request.id, item.key]))
  for (const pair of pairs) {
    const base = next.get(pair.incoming.key) ?? next.get(localKeyOf.get(pair.local.request.id))
    const outcome = decide(pair, { base, isEdited })
    requestIds.set(pair.incoming.request.id, pair.local.request.id)
    if (outcome.kind === 'differs') counts.differs += 1
    else if (outcome.kind === 'unchanged') counts.unchanged += 1
    else if (outcome.kind === 'keptYours') counts.keptYours += 1
    else if (outcome.kind === 'replaced') {
      const { request } = pair.local
      const replacement = { previous: request, next: { ...pair.incoming.request, id: request.id, folderId: request.folderId, sortOrder: request.sortOrder, timestamp: request.timestamp, examples: request.examples || pair.incoming.request.examples } }
      const fields = changesActive(resolvedVia(request, targets), resolvedVia(replacement.next, targets), reach)
      if (fields.length > 0) {
        counts.heldRequests += 1
        heldReplacements.push({ ...replacement, name: request.name, fields, key: pair.incoming.key, hash: outcome.hash })
        continue
      }
      counts.replaced += 1
      replacements.push(replacement)
      owners.push({ key: pair.incoming.key, requestId: request.id })
    } else {
      counts.conflicts += 1
      const folderId = pair.local.request.folderId
      const copyId = newId()
      additions.push({ ...pair.incoming.request, id: copyId, name: REIMPORT_TEXT.fromFile(pair.incoming.request.name), folderId, sortOrder: place(folderId || ROOT_ID) })
      owners.push({ key: pair.incoming.key, requestId: copyId })
    }
    if (outcome.hash !== undefined) next.set(pair.incoming.key, outcome.hash)
  }
  for (const item of added) {
    if (next.has(item.key)) {
      counts.deleted += 1
      continue
    }
    const folderId = idOf.get(item.request.folderId) ?? candidate.id
    counts.added += 1
    requestIds.set(item.request.id, item.request.id)
    additions.push({ ...item.request, folderId, sortOrder: place(folderId || ROOT_ID) })
    owners.push({ key: item.key, requestId: item.request.id })
    next.set(item.key, contentHash(item.request))
  }
  counts.notInFile = notInFile.length
  return { name: group.name, candidate: candidate.id, folderMap: idOf, requestIds, created, changes, replacements, heldReplacements, additions, owners, counts, baseline: Object.fromEntries(next) }
}

function candidatesOf(group, localTree, namedLocally) {
  if (group.root === TOP) return [{ id: TOP, folder: null, requests: requestsUnder(localTree, TOP) }]
  return (namedLocally.get(nameKey(group.name)) ?? []).map((folder) => ({ id: folder.id, folder, requests: requestsUnder(localTree, folder.id) }))
}

function groupsOf(incomingTree) {
  const roots = foldersIn(incomingTree, ROOT_ID).map((folder) => ({ root: folder.id, folder, name: folder.name, requests: requestsUnder(incomingTree, folder.id) }))
  const loose = requestsUnder(incomingTree, TOP)
  return loose.length > 0 ? [...roots, { root: TOP, folder: null, name: '', requests: loose }] : roots
}

export function planReimport(local, incoming, { baselines, isEdited, reach, newId }) {
  const localTree = buildCollectionTree(local.folders, local.requests)
  const incomingTree = buildCollectionTree(incoming.folders, incoming.requests)
  const place = appender(local)
  const claimed = new Set()
  const chosen = []
  const namedLocally = Map.groupBy(foldersIn(localTree, ROOT_ID), (folder) => nameKey(folder.name))
  for (const group of groupsOf(incomingTree)) {
    const ranked = candidatesOf(group, localTree, namedLocally)
      .filter((candidate) => !claimed.has(candidate.id))
      .map((candidate) => ({ candidate, found: pairRequests(candidate.requests, group.requests) }))
      .filter(({ found }) => found.pairs.length > 0)
      .sort((first, second) => second.found.pairs.length - first.found.pairs.length)
    if (ranked.length === 0) continue
    claimed.add(ranked[0].candidate.id)
    chosen.push({ group, ...ranked[0], sameName: ranked.length })
  }
  const localIdOf = new Map(chosen.flatMap(({ found }) => found.pairs.map((pair) => [pair.incoming.request.id, pair.local.request.id])))
  return chosen.map(({ group, candidate, found, sameName }) => ({
    ...planGroup({ group, candidate, found, localIdOf, incomingTree, localTree, baseline: baselines[candidate.id] ?? {}, isEdited, reach, place, newId }),
    sameName,
  }))
}

export function withoutMatched(data, plans, existingFlows) {
  const folderMap = new Map(plans.flatMap((plan) => [...plan.folderMap]))
  const requestIds = new Map(plans.flatMap((plan) => [...plan.requestIds]))
  const dropped = new Map((data.flows ?? []).filter((flow) => existingFlows.has(flow.name)).map((flow) => [flow.id, existingFlows.get(flow.name)]))
  const relinked = (step) => ({
    ...step,
    ...(requestIds.has(step.requestId) && { requestId: requestIds.get(step.requestId) }),
    ...(dropped.has(step.flowId) && { flowId: dropped.get(step.flowId) }),
  })
  return {
    ...data,
    requests: data.requests
      .filter((request) => !folderMap.has(request.folderId))
      .map((request) => (isLink(request) && requestIds.has(request.linkedTo) ? { ...request, linkedTo: requestIds.get(request.linkedTo) } : request)),
    folders: data.folders.filter((folder) => !folderMap.has(folder.id)),
    environments: data.environments.map((environment) => (folderMap.has(environment.folderId) ? { ...environment, folderId: folderMap.get(environment.folderId) } : environment)),
    flows: (data.flows ?? [])
      .filter((flow) => !existingFlows.has(flow.name))
      .map((flow) => ({ ...flow, steps: mapSteps(flow.steps, relinked) })),
  }
}

const incomingGroups = (data) => groupsOf(buildCollectionTree(data.folders, data.requests))

export const baselinesOf = (data) => Object.fromEntries(incomingGroups(data).map((group) => [group.root, Object.fromEntries(group.requests.map((item) => [item.key, contentHash(item.request)]))]))

export const baselineOwnersOf = (data) => incomingGroups(data).flatMap((group) => group.requests.map((item) => ({ requestId: item.request.id, collection: group.root, key: item.key, after: contentHash(item.request) })))

export function appliedPlan(plan, includeHeld) {
  const patches = plan.changes
    .map((change) => ({ id: change.id, patch: includeHeld ? { ...change.patch, ...change.held } : change.patch }))
    .filter(({ patch }) => Object.keys(patch).length > 0)
  if (!includeHeld) return { ...plan, patches }
  const owners = [...plan.owners, ...plan.heldReplacements.map(({ key, next }) => ({ key, requestId: next.id }))]
  const baseline = { ...plan.baseline, ...Object.fromEntries(plan.heldReplacements.map(({ key, hash }) => [key, hash])) }
  return { ...plan, patches, owners, replacements: [...plan.replacements, ...plan.heldReplacements], baseline }
}

const holdsActiveSettings = (settings) => {
  const { headers, auth, preScript, postScript } = normalizeScopeSettings(settings)
  return !EMPTY_PAIRS.includes(headers) || auth.type !== '' || preScript !== '' || postScript !== ''
}

const withoutNames = (text, names) => JSON.stringify(Object.fromEntries(Object.entries(parseVariables(text)).filter(([name]) => !names.includes(name))), null, 2)

function splitEnvironments(incoming, existing, { folders, isTaken, isScopedList, holdNew }) {
  const split = { safe: [], shadows: [], held: [] }
  const folderIds = new Set(folders.map((folder) => folder.id))
  const becomesChosen = (folderId) => (
    folderId === TOP
      ? !existing.some((environment) => !isScoped(environment, folders))
      : folderIds.has(folderId) && offeredEnvironments(existing, folders, folderId).own.length === 0
  )
  for (const candidate of incoming) {
    if (!isPlainObject(candidate) || typeof candidate.variables !== 'string') {
      split.safe.push(candidate)
      continue
    }
    const folderId = isScopedList && typeof candidate.folderId === 'string' ? candidate.folderId : TOP
    const joined = joinedEnvironment(existing, { name: candidate.name, folderId }, folders)
    if (joined) {
      const additions = parseVariables(candidate.variables)
      const current = parseVariables(joined.variables)
      const names = isPlainObject(additions) && isPlainObject(current) ? Object.keys(missingFrom(current, additions)).filter((name) => isTaken(folderId, name)) : []
      split.shadows.push(...names)
      split.safe.push(names.length > 0 ? { ...candidate, variables: withoutNames(candidate.variables, names) } : candidate)
    } else if (holdNew || becomesChosen(folderId)) {
      split.held.push(candidate.name)
    } else split.safe.push(candidate)
  }
  return split
}

export function splitCollectionLevel(remainder, { isOpen, currentVariables, isTaken, environments, globalEnvironments, folders, holdNew }) {
  const incoming = isPlainObject(remainder.variables) ? remainder.variables : {}
  const current = parseVariables(currentVariables || '')
  const hidden = Object.keys(isPlainObject(current) ? missingFrom(current, incoming) : {}).filter((name) => isTaken(TOP, name))
  const scoped = splitEnvironments(remainder.environments ?? [], environments, { folders, isTaken, isScopedList: true, holdNew })
  const shared = splitEnvironments(remainder.globals ?? [], globalEnvironments, { folders, isTaken, isScopedList: false, holdNew })
  const shadows = [...new Set([...hidden, ...scoped.shadows, ...shared.shadows])]
  const settings = isOpen && holdsActiveSettings(remainder.settings)
  const environmentsHeld = [...scoped.held, ...shared.held]
  return {
    shadows,
    settings,
    environments: environmentsHeld,
    isHeld: settings || shadows.length > 0 || environmentsHeld.length > 0,
    safe: {
      ...remainder,
      variables: Object.fromEntries(Object.entries(incoming).filter(([name]) => !hidden.includes(name))),
      environments: scoped.safe,
      globals: shared.safe,
      ...(settings && { settings: undefined }),
    },
  }
}
