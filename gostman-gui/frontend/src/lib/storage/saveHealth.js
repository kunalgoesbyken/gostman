import { create } from 'zustand'

export const useSaveHealth = create(() => ({ failures: {} }))

const retries = new Map()

export const selectUnsaved = (state) => Object.keys(state.failures).length > 0

export const selectFirstReason = (state) => Object.values(state.failures)[0] ?? ''

export const hasSaveFailure = (key) => Object.hasOwn(useSaveHealth.getState().failures, key)

export const isUnsaved = () => selectUnsaved(useSaveHealth.getState())

export function reportSaveFailure(key, reason) {
  const { failures } = useSaveHealth.getState()
  useSaveHealth.setState({ failures: { ...failures, [key]: reason } })
}

export function clearSaveFailure(key) {
  if (!hasSaveFailure(key)) return
  const { failures } = useSaveHealth.getState()
  const { [key]: cleared, ...rest } = failures
  useSaveHealth.setState({ failures: rest })
}

export function registerRetry(key, retry) {
  retries.set(key, retry)
  return () => {
    if (retries.get(key) === retry) retries.delete(key)
  }
}

export const retrySaves = () => retries.forEach((retry) => retry())

export const settleSaves = () => Promise.all([...retries.values()].map((retry) => retry()))

window.addEventListener('beforeunload', (event) => {
  if (!isUnsaved()) return
  event.preventDefault()
  event.returnValue = ''
})
