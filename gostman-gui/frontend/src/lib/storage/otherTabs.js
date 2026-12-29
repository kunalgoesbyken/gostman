import { DATA_TEXT } from '../dataText'
import { settleSaves } from './saveHealth'
import { markDataDeleted } from './storage'
import { skipUnchangedSaves } from './unsavedEdits'
import { useAppStore } from '../../store/appStore'

const ADOPT_ATTEMPTS = 3

const WATCHED = [
  'folders', 'requestHistory', 'cookies', 'flows', 'specs', 'environments', 'activeEnvironmentId', 'globalEnvironments',
  'activeGlobalEnvironmentId', 'collectionVariables', 'collectionVariablesMeta', 'collectionSettings',
]

const store = () => useAppStore.getState()

const watched = (state) => WATCHED.map((name) => state[name])

const isUnchanged = (before, after) => before.every((value, index) => value === after[index])

export const whenHydrated = () => new Promise((resolve) => {
  if (store().hydrated) {
    resolve()
    return
  }
  const stop = useAppStore.subscribe((state) => {
    if (!state.hydrated) return
    stop()
    resolve()
  })
})

export function createOtherTabsActions(backend, attempt, holding) {
  const tabs = backend.otherTabs
  if (!tabs) return null

  async function takeIn() {
    for (let tries = 0; tries < ADOPT_ATTEMPTS; tries += 1) {
      await settleSaves()
      const before = watched(store())
      const data = await backend.load()
      if (isUnchanged(before, watched(store()))) {
        store().hydrate(data)
        skipUnchangedSaves()
        return
      }
    }
    throw new Error(DATA_TEXT.otherTabBusy)
  }

  let running = null
  let again = false

  const takeInWhenIdle = attempt(DATA_TEXT.otherTabFailed, () => holding(async () => {
    do {
      again = false
      await whenHydrated()
      await takeIn()
    } while (again)
  }))

  const change = () => {
    if (running) {
      again = true
      return
    }
    running = takeInWhenIdle().finally(() => {
      running = null
    })
  }

  const reset = () => {
    store().suspendPersistence()
    useAppStore.persist.clearStorage()
    markDataDeleted()
    window.location.reload()
  }

  return { follow: () => tabs.follow({ onChange: change, onReset: reset }) }
}
