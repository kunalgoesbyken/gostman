import { compactFlow } from '../flows/model'

const LISTS = ['environments', 'globalEnvironments']
const VALUES = ['activeEnvironmentId', 'activeGlobalEnvironmentId', 'collectionVariables', 'collectionVariablesMeta', 'collectionSettings']

const same = (first, second) => first === second || JSON.stringify(first) === JSON.stringify(second)

const byId = (items) => new Map(items.map((item) => [item.id, item]))

const withoutView = (folder) => (folder ? { ...folder, isOpen: false } : folder)

export function snapshotOf(state) {
  return {
    requests: byId(state.requests),
    folders: byId(state.folders),
    environments: byId(state.environments),
    globalEnvironments: byId(state.globalEnvironments),
    flows: byId(state.flows),
    values: Object.fromEntries(VALUES.map((key) => [key, state[key]])),
  }
}

function listChanges(kind, before, after, extra = {}) {
  const changes = []
  for (const [id, item] of after) {
    const old = before.get(id)
    if (!same(old, item)) changes.push({ kind, id, before: old, after: item, ...extra })
  }
  return changes
}

export function changesBetween(before, after) {
  const folderFields = []
  for (const [id, folder] of after.folders) {
    const old = before.folders.get(id)
    if (!old) continue
    for (const field of Object.keys(folder)) {
      if (field !== 'isOpen' && !same(old[field], folder[field])) folderFields.push({ kind: 'field', id, field, before: old[field], after: folder[field] })
    }
  }
  return [
    ...listChanges('request', before.requests, after.requests),
    ...listChanges('folder', new Map(), new Map([...after.folders].filter(([id]) => !before.folders.has(id)))),
    ...folderFields,
    ...LISTS.flatMap((list) => listChanges('environment', before[list], after[list], { list })),
    ...listChanges('flow', before.flows, after.flows),
    ...VALUES.filter((key) => !same(before.values[key], after.values[key])).map((key) => ({ kind: 'value', key, before: before.values[key], after: after.values[key] })),
  ]
}

function isUntouched(change, current, expected, dirty) {
  switch (change.kind) {
    case 'request':
      return same(current.requests.get(change.id), expected) && !dirty.requests.has(change.id)
    case 'folder':
      return same(withoutView(current.folders.get(change.id)), withoutView(expected))
    case 'field':
      return current.folders.has(change.id) && same(current.folders.get(change.id)[change.field], expected)
    case 'environment':
      return same(current[change.list].get(change.id), expected)
    case 'flow':
      return same(current.flows.get(change.id), expected) && !dirty.flows.has(change.id)
    default:
      return same(current.values[change.key], expected)
  }
}

function removableFolders(candidates, state, doomedRequests) {
  const doomed = new Set(candidates)
  let changed = true
  while (changed) {
    changed = false
    for (const id of [...doomed]) {
      const holdsRequest = state.requests.some((request) => request.folderId === id && !doomedRequests.has(request.id))
      const holdsFolder = state.folders.some((folder) => folder.parentId === id && !doomed.has(folder.id))
      if (holdsRequest || holdsFolder) {
        doomed.delete(id)
        changed = true
      }
    }
  }
  return doomed
}

const replacedIn = (items, id, item) => {
  if (item === undefined) return items.filter((other) => other.id !== id)
  return items.some((other) => other.id === id) ? items.map((other) => (other.id === id ? item : other)) : [...items, item]
}

export async function moveChanges({ backend, store, appStore }, changes, toBefore, dirty) {
  const from = toBefore ? 'after' : 'before'
  const to = toBefore ? 'before' : 'after'
  const state = store()
  const current = snapshotOf(state)
  let moved = changes.filter((change) => isUntouched(change, current, change[from], dirty))
  const ofKind = (kind) => moved.filter((change) => change.kind === kind)

  const doomedRequests = new Set(ofKind('request').filter((change) => change[to] === undefined).map((change) => change.id))
  const folderCandidates = ofKind('folder').filter((change) => change[to] === undefined).map((change) => change.id)
  const doomedFolders = removableFolders(folderCandidates, state, doomedRequests)
  moved = moved.filter((change) => change.kind !== 'folder' || change[to] !== undefined || doomedFolders.has(change.id))

  const created = ofKind('folder').filter((change) => change[to] !== undefined).map((change) => change[to])
  if (created.length > 0) {
    store().addFolders(created)
    const stored = byId(store().folders)
    for (const change of ofKind('folder').filter((item) => item[to] !== undefined)) change[to] = stored.get(change.id)
  }
  const fieldPatches = Array.from(Map.groupBy(ofKind('field'), (change) => change.id), ([id, fields]) => Object.fromEntries([['id', id], ...fields.map((change) => [change.field, change[to]])]))
  if (fieldPatches.length > 0) store().patchFolders(fieldPatches)

  const savedChanges = ofKind('request').filter((change) => change[to] !== undefined)
  if (savedChanges.length > 0) {
    store().upsertRequests(await backend.saveRequests(savedChanges.map((change) => change[to])))
    const stored = byId(store().requests)
    for (const change of savedChanges) change[to] = stored.get(change.id)
  }
  if (doomedRequests.size > 0) {
    const openTabs = store().tabs.filter((tab) => doomedRequests.has(tab.request?.id)).map((tab) => tab.id)
    await backend.deleteRequests([...doomedRequests])
    store().closeTabs(openTabs)
    store().removeRequests([...doomedRequests])
  }
  if (doomedFolders.size > 0) store().removeFolders([...doomedFolders])
  if (created.length + fieldPatches.length + doomedFolders.size > 0) await backend.saveFolders(store().folders)

  const patch = {}
  for (const list of LISTS) {
    const listed = ofKind('environment').filter((change) => change.list === list)
    if (listed.length > 0) patch[list] = listed.reduce((items, change) => replacedIn(items, change.id, change[to]), store()[list])
  }
  for (const change of ofKind('value')) patch[change.key] = change[to]
  if (Object.keys(patch).length > 0) appStore.setState(patch)

  const flowChanges = ofKind('flow')
  if (flowChanges.length > 0) {
    const flows = flowChanges.reduce((items, change) => replacedIn(items, change.id, change[to]), store().flows)
    store().setFlows(flows)
    await backend.saveFlows(flows.map(compactFlow))
  }
  return { moved, kept: changes.length - moved.length }
}
