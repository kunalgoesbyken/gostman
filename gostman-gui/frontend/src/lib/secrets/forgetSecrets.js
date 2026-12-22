import { secretNamesOf } from '../variables/variableScopes'

export const GAP_ENVIRONMENT = 'environment'
export const GAP_GLOBAL = 'global'
export const GAP_COLLECTION = 'collection'
export const GAP_FOLDER = 'folder'

export const SHARED_LIST_ID = 'collection'
const SEPARATOR = '\u0000'

function secretMarks(state) {
  const marks = new Map()
  const add = (kind, owner, meta) => {
    for (const name of secretNamesOf(meta)) marks.set([kind, owner, name].join(SEPARATOR), { kind, owner, name })
  }
  for (const environment of state.environments) add(GAP_ENVIRONMENT, environment.id, environment.meta)
  for (const environment of state.globalEnvironments) add(GAP_GLOBAL, environment.id, environment.meta)
  add(GAP_COLLECTION, SHARED_LIST_ID, state.collectionVariablesMeta)
  for (const folder of state.folders) add(GAP_FOLDER, folder.id, folder.collectionVariablesMeta)
  return marks
}

const listsOf = (state) => [state.environments, state.globalEnvironments, state.collectionVariablesMeta, state.folders]

const isSameLists = (state, previous) => listsOf(state).every((list, index) => list === listsOf(previous)[index])

export function removedSecrets(state, previous) {
  const kept = secretMarks(state)
  return Array.from(secretMarks(previous)).filter(([key]) => !kept.has(key)).map(([, mark]) => mark)
}

export function watchRemovedSecrets(store, forget) {
  if (!forget) return () => {}
  return store.subscribe((state, previous) => {
    const isEdit = state.hydrated && previous.hydrated && state.loadCount === previous.loadCount
    if (!isEdit || isSameLists(state, previous)) return
    const removed = removedSecrets(state, previous)
    if (removed.length > 0) forget(removed).catch(() => {})
  })
}

const NO_NAMES = []

export const gapNames = (gaps, kind, owner) => gaps?.[kind]?.[owner] ?? NO_NAMES
