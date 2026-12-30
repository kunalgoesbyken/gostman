import { isPlainObject, parseJSON } from '../dataUtils'

const SHARED = ''

export const holdsCollections = (workspacePath) => workspacePath === ''

const asShared = (environment) => ({ ...environment, folderId: SHARED })

const indexes = new WeakMap()

const byIdOf = (folders) => {
  if (!indexes.has(folders)) indexes.set(folders, new Map(folders.map((folder) => [folder.id, folder])))
  return indexes.get(folders)
}

function folderIdsUp(byId, folderId) {
  const chain = []
  for (let folder = byId.get(folderId); folder && !chain.includes(folder.id); folder = byId.get(folder.parentId)) chain.push(folder.id)
  return chain
}

const scopeOf = (environment, byId) => (environment.folderId && byId.has(environment.folderId) ? environment.folderId : SHARED)

export const isScoped = (environment, folders) => scopeOf(environment, byIdOf(folders)) !== SHARED

export const joinedEnvironment = (environments, candidate, folders) => (
  environments.find((environment) => environment.name === candidate.name && isSameScope(environment, candidate, folders))
)

export const isSameScope = (first, second, folders) => {
  const byId = byIdOf(folders)
  return scopeOf(first, byId) === scopeOf(second, byId)
}

export const isOfferedWith = (child, parent, folders) => {
  const byId = byIdOf(folders)
  const parentScope = scopeOf(parent, byId)
  return parentScope === SHARED || folderIdsUp(byId, scopeOf(child, byId)).includes(parentScope)
}

export const collectionIdOf =(folders, folderId) => folderIdsUp(byIdOf(folders), folderId).at(-1) || SHARED

export const isCollectionFolder = (folders, folderId) => Boolean(folderId) && collectionIdOf(folders, folderId) === folderId

export const isCollectionRoot = (folders, folderId, workspacePath) => holdsCollections(workspacePath) && isCollectionFolder(folders, folderId)

export function offeredEnvironments(environments, folders, folderId) {
  const byId = byIdOf(folders)
  const chain = folderIdsUp(byId, folderId)
  return {
    collectionId: chain[chain.length - 1] || SHARED,
    own: environments.filter((environment) => chain.includes(scopeOf(environment, byId))),
    shared: environments.filter((environment) => scopeOf(environment, byId) === SHARED),
  }
}

const findById = (environments, id) => (id ? environments.find((environment) => environment.id === id) : undefined)

export function chosenEnvironment(state, folderId, givenId) {
  const { collectionId, own, shared } = offeredEnvironments(state.environments, state.folders, folderId)
  const offered = [...own, ...shared]
  const given = findById(offered, givenId)
  if (given) return given
  if (own.length > 0) return findById(offered, state.environmentChoices?.[collectionId]) || own[0]
  return findById(shared, state.activeEnvironmentId) || shared[0]
}

export function choiceFor(state, folderId, environmentId) {
  const { collectionId, own, shared } = offeredEnvironments(state.environments, state.folders, folderId)
  if (!findById([...own, ...shared], environmentId)) return {}
  if (own.length === 0) return { activeEnvironmentId: environmentId }
  return { environmentChoices: { ...state.environmentChoices, [collectionId]: environmentId } }
}

export const isChosen = (state, environment) => chosenEnvironment(state, environment.folderId || SHARED)?.id === environment.id

export const startsSharedList = (state, environment) => (
  !isScoped(environment, state.folders) && state.environments.every((candidate) => isScoped(candidate, state.folders))
)

const owningCollections = ({ environments, folders }) => [...new Set(
  environments.filter((environment) => isScoped(environment, folders)).map((environment) => collectionIdOf(folders, environment.folderId)),
)]

export function keptChoices(before, after) {
  const known = new Set(before.folders.map((folder) => folder.id))
  return owningCollections(after).filter((collectionId) => known.has(collectionId)).reduce((state, collectionId) => {
    const previous = chosenEnvironment(before, collectionId)
    if (!previous || previous.id === chosenEnvironment(state, collectionId)?.id) return state
    return { ...state, ...choiceFor(state, collectionId, previous.id) }
  }, after).environmentChoices
}

export const scopeForNew = (environments, folders, folderId) => {
  const { collectionId, own } = offeredEnvironments(environments, folders, folderId)
  return own.length > 0 ? collectionId : SHARED
}

export function environmentGroups(environments, folders, folderId) {
  const byId = byIdOf(folders)
  const { collectionId, own, shared } = offeredEnvironments(environments, folders, folderId)
  const listed = new Set([...own, ...shared])
  const others = new Map()
  for (const environment of environments.filter((candidate) => !listed.has(candidate))) {
    const scope = scopeOf(environment, byId)
    others.set(scope, [...(others.get(scope) || []), environment])
  }
  const named = (id, members) => ({ id, name: byId.get(id)?.name || '', environments: members })
  return [
    ...(collectionId ? [named(collectionId, own)] : []),
    { id: SHARED, name: '', environments: shared },
    ...Array.from(others, ([id, members]) => named(id, members)),
  ]
}

export function environmentsForShare(environments, folders, selectedFolders) {
  const byId = byIdOf(folders)
  const kept = new Set(selectedFolders.map((folder) => folder.id))
  const root = selectedFolders.find((folder) => !kept.has(folder.parentId))
  const above = root ? folderIdsUp(byId, root.id) : []
  return environments.flatMap((environment) => {
    const scope = scopeOf(environment, byId)
    if (scope === SHARED || kept.has(scope)) return [environment]
    return above.includes(scope) ? [{ ...environment, folderId: root.id }] : []
  })
}

export const ownsCollectionVariables = (folder) => typeof folder?.collectionVariables === 'string'

export const hasCollectionLists = (folders) => folders.some(ownsCollectionVariables)

const variablesOf = (folder) => {
  const parsed = parseJSON(folder.collectionVariables || '{}', null)
  return isPlainObject(parsed) ? parsed : {}
}

export function variableHolders(folders, folderId) {
  const byId = byIdOf(folders)
  return folderIdsUp(byId, folderId).map((id) => byId.get(id)).filter(ownsCollectionVariables).reverse()
}

export const variableHolderFor = (folders, folderId) => variableHolders(folders, folderId).at(-1)

export const ownedVariableCount = (folders) => folders.filter(ownsCollectionVariables).reduce((count, folder) => count + Object.keys(variablesOf(folder)).length, 0)

export function foldersForShare(folders, selectedFolders, shared = {}) {
  const kept = new Set(selectedFolders.map((folder) => folder.id))
  const root = selectedFolders.find((folder) => !kept.has(folder.parentId))
  const above = root ? variableHolders(folders, root.id).filter((folder) => folder.id !== root.id) : []
  if (above.length === 0 && Object.keys(shared).length === 0) return selectedFolders
  const carried = Object.assign({}, shared, ...above.map(variablesOf), ownsCollectionVariables(root) ? variablesOf(root) : {})
  return selectedFolders.map((folder) => (folder === root ? { ...folder, collectionVariables: JSON.stringify(carried, null, 2) } : folder))
}

export const scopedImport = (data, workspacePath) => (
  holdsCollections(workspacePath) ? data : { ...data, environments: data.environments.map(asShared) }
)

export function scopedFolderNames(data) {
  const holding = new Set(data.environments.map((environment) => environment.folderId).filter(Boolean))
  const namesOf = (holds) => data.folders.filter(holds).map((folder) => folder.name)
  return {
    environments: namesOf((folder) => holding.has(folder.id)),
    variables: namesOf((folder) => Object.keys(variablesOf(folder)).length > 0),
  }
}

export function collectionFolders(folders) {
  const byId = byIdOf(folders)
  return folders.filter((folder) => !byId.has(folder.parentId))
}
