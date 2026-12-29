import { create } from 'zustand'
import { omit } from '../dataUtils'
import { MINUTE_MS } from '../time'

export const useSaveHealth = create(() => ({ failures: {} }))

const retries = new Map()

const RETRY_FIRST_MS = 5000
const RETRY_LAST_MS = MINUTE_MS

export const RETRY_AFTER_CHANGE_MS = 2000

export const SAVE = { folders: 'folders', history: 'history', cookies: 'cookies', environments: 'environments', scopes: 'scopes', collectionSettings: 'collectionSettings' }

const FOLDER_SAVES = [SAVE.folders, SAVE.environments, SAVE.scopes, SAVE.collectionSettings]

export const retryDelay = (failures) => Math.min(RETRY_LAST_MS, RETRY_FIRST_MS * 2 ** (failures - 1))

export const selectUnsaved = (state) => Object.keys(state.failures).length > 0

export const selectFirstReason = (state) => Object.values(state.failures)[0] ?? ''

export const hasSaveFailure = (key) => Object.hasOwn(useSaveHealth.getState().failures, key)

export const isUnsaved = () => selectUnsaved(useSaveHealth.getState())

export const failedFolderSave = () => {
  const { failures } = useSaveHealth.getState()
  return FOLDER_SAVES.map((key) => failures[key]).find((reason) => reason !== undefined)
}

export function reportSaveFailure(key, reason) {
  const { failures } = useSaveHealth.getState()
  useSaveHealth.setState({ failures: { ...failures, [key]: reason } })
}

export function clearSaveFailure(key) {
  if (!hasSaveFailure(key)) return
  const { failures } = useSaveHealth.getState()
  useSaveHealth.setState({ failures: omit(failures, key) })
}

export function registerRetry(key, retry) {
  retries.set(key, retry)
  return () => {
    if (retries.get(key) === retry) retries.delete(key)
  }
}

export const retrySaves = () => retries.forEach((retry) => retry())

export const settleSaves = () => Promise.all([...retries.values()].map((retry) => retry()))

function warnBeforeUnload(event) {
  if (!isUnsaved()) return
  event.preventDefault()
  event.returnValue = ''
}

export function warnOfUnsavedOnLeave() {
  window.addEventListener('beforeunload', warnBeforeUnload)
  return () => window.removeEventListener('beforeunload', warnBeforeUnload)
}
