export const REACH_IDLE = 'idle'
export const REACH_CHECKING = 'checking'
export const REACH_ASKING = 'asking'

const TRACKED = ['folders', 'environments', 'activeEnvironmentId', 'globalEnvironments', 'activeGlobalEnvironmentId', 'collectionVariables', 'collectionVariablesMeta', 'collectionSettings']

let clean = {}
let skipsUnchanged = false

const pickTracked = (values) => Object.fromEntries(TRACKED.filter((key) => key in values).map((key) => [key, values[key]]))

export const markSaved = (values = {}) => {
  clean = { ...clean, ...pickTracked(values) }
}

export const skipUnchangedSaves = () => {
  skipsUnchanged = true
}

export const isUnchanged = (values) => {
  const tracked = Object.entries(pickTracked(values ?? {}))
  return skipsUnchanged && tracked.length > 0 && tracked.every(([key, value]) => clean[key] === value)
}

export const hasUnsavedEdits = (state) => TRACKED.some((key) => state[key] !== clean[key])

export function watchLoads(store) {
  clean = pickTracked(store.getState())
  return store.subscribe((state, previous) => {
    if (state.loadCount === previous.loadCount) return
    clean = pickTracked(state)
    skipsUnchanged = false
  })
}
