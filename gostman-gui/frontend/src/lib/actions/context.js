import { failureText as failureOf } from '../response/responseError'
import { cancelExecution } from '../run/execution'
import { DIALOG_TEXT } from '../shell/dialogText'
import { findActiveEnvironment, selectActiveTab, selectActiveVariables } from '../../store/selectors'

let sendSequence = 0

export const nextSendSequence = () => {
  sendSequence += 1
  return sendSequence
}

export function createActionContext(backend, appStore) {
  const store = () => appStore.getState()
  const activeTab = () => selectActiveTab(store())
  const tabById = (tabId) => store().tabs.find((candidate) => candidate.id === tabId)
  const activeVariables = () => selectActiveVariables(store())
  const activeEnvironmentId = () => findActiveEnvironment(store())?.id || ''
  const warn = (title, error) => store().showAlert(title, failureOf(error), DIALOG_TEXT.ok, 'warning')

  const attempt = (failureTitle, run) => async (...args) => {
    try {
      return await run(...args)
    } catch (error) {
      warn(failureTitle, error)
    }
  }

  const promptForName = (title, message, currentName, onName, confirmText = DIALOG_TEXT.rename) => {
    store().showPrompt(title, message, currentName, '', (name) => {
      const trimmed = name?.trim()
      if (trimmed && trimmed !== currentName) onName(trimmed)
    }, confirmText)
  }

  const cancelTab = (tab) => {
    if (tab?.pendingId) cancelExecution(backend, tab.pendingId)
  }

  const starters = []

  const onStart = (starter) => {
    starters.push(starter)
  }

  const start = () => {
    const stops = starters.map((starter) => starter())
    return () => Promise.allSettled(stops.reverse().map((stop) => new Promise((resolve) => resolve(stop?.()))))
  }

  return { backend, appStore, store, activeTab, tabById, activeVariables, activeEnvironmentId, attempt, promptForName, cancelTab, onStart, start }
}
