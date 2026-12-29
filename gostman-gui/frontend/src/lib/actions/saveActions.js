import { getPreferences } from '../appearance/preferences'
import { hasLostSecret } from '../auth/authSecrets'
import { messageOf } from '../response/responseError'
import { STATUS_BAR_TEXT } from '../shell/statusBarText'
import { RETRY_AFTER_CHANGE_MS, clearSaveFailure, registerRetry, reportSaveFailure, retryDelay, retrySaves } from '../storage/saveHealth'
import { onLeaveWorkspace } from '../storage/leaveWorkspace'
import { REACH_IDLE } from '../storage/unsavedEdits'
import { isTabDirty, savedForTab, tabTitle } from '../tabs/tabDisplay'
import { WORKSPACE_ACTIONS_TEXT as TEXT } from '../workspaceActionsText'
import { isDocumentTab, isFlowTab, isSpecTab } from '../../store/selectors'

const AUTO_SAVE_DELAY_MS = 1000

const byId = (items) => new Map(items.map((item) => [item.id, item]))

const savedLookup = (state) => ({ requests: byId(state.requests), flows: byId(state.flows), specs: byId(state.specs) })

const isWorkspaceReady = (state) => state.hydrated && state.reachState === REACH_IDLE && !state.workspaceStatus.unreachable

function isSavable(tab, lookup) {
  const stored = savedForTab(tab, lookup)
  return Boolean(stored) && !tab.pastRequest && tab.diskChange !== stored && !hasLostSecret(tab)
}

const isDirty = (tab, lookup) => isTabDirty(tab, savedForTab(tab, lookup))

export function createSaveActions(ctx) {
  const { appStore, store, tabById } = ctx
  const failures = new Map()
  const timers = new Map()
  const reloads = new Set()

  const writerOf = (tab) => {
    if (isFlowTab(tab)) return ctx.flows.write
    if (isSpecTab(tab)) return ctx.specs.write
    return ctx.requests.write
  }

  const failureKey = (tabId) => `tab:${tabId}`

  function forgive(tabId) {
    const failed = failures.get(tabId)
    if (!failed) return
    clearTimeout(failed.timer)
    failed.unregister()
    failures.delete(tabId)
    clearSaveFailure(failureKey(tabId))
  }

  const armRetry = (tabId, count) => setTimeout(() => retry(tabId), retryDelay(count))

  function fail(tab, error) {
    const previous = failures.get(tab.id)
    clearTimeout(previous?.timer)
    const count = (previous?.count ?? 0) + 1
    reportSaveFailure(failureKey(tab.id), TEXT.tabNotSaved({ name: tabTitle(tab), reason: messageOf(error) }))
    failures.set(tab.id, {
      count,
      timer: armRetry(tab.id, count),
      unregister: previous?.unregister ?? registerRetry(failureKey(tab.id), () => retry(tab.id)),
    })
  }

  async function write(tab) {
    try {
      await writerOf(tab)(tab.id)
      forgive(tab.id)
      return { tab }
    } catch (error) {
      fail(tab, error)
      return { tab, error }
    }
  }

  function retry(tabId) {
    const tab = tabById(tabId)
    const state = store()
    const lookup = savedLookup(state)
    if (!tab || !isSavable(tab, lookup) || !isDirty(tab, lookup)) {
      forgive(tabId)
      return undefined
    }
    if (isWorkspaceReady(state)) return write(tab)
    const failed = failures.get(tabId)
    clearTimeout(failed.timer)
    failed.timer = armRetry(tabId, failed.count)
    return undefined
  }

  async function saveAll() {
    await reloaded()
    const lookup = savedLookup(store())
    const dirty = store().tabs.filter((tab) => isDirty(tab, lookup))
    const ready = dirty.filter((tab) => isSavable(tab, lookup))
    const outcomes = []
    for (const tab of ready) outcomes.push(await write(tab))
    const failed = outcomes.filter((outcome) => outcome.error)
    const parts = [
      outcomes.length > failed.length && TEXT.savedTabs(outcomes.length - failed.length),
      failed.length > 0 && TEXT.saveAllFailed(failed.map(({ tab }) => tabTitle(tab))),
      dirty.length > ready.length && TEXT.saveAllLeftOut(dirty.length - ready.length),
    ].filter(Boolean)
    const action = failed.length > 0 ? { label: STATUS_BAR_TEXT.retrySave, run: retrySaves } : null
    store().showNotice(parts.length > 0 ? parts.join(' ') : TEXT.saveAllNothing, null, action, failed.length > 0)
  }

  function isAutoSavable(tab, state) {
    if (!getPreferences().autoSave || isDocumentTab(tab) || state.isRestricted) return false
    const lookup = savedLookup(state)
    return isWorkspaceReady(state) && isSavable(tab, lookup) && isDirty(tab, lookup)
  }

  function runAutoSave(tabId) {
    clearTimeout(timers.get(tabId))
    timers.delete(tabId)
    const tab = tabById(tabId)
    if (!tab) return undefined
    if (reloads.size > 0) {
      scheduleAutoSave(tabId)
      return undefined
    }
    return isAutoSavable(tab, store()) ? write(tab) : undefined
  }

  function scheduleAutoSave(tabId) {
    clearTimeout(timers.get(tabId))
    timers.set(tabId, setTimeout(() => runAutoSave(tabId), failures.has(tabId) ? RETRY_AFTER_CHANGE_MS : AUTO_SAVE_DELAY_MS))
  }

  const flush = () => Promise.all([...timers.keys()].map(runAutoSave))

  const reloaded = () => Promise.allSettled([...reloads])

  const settle = () => reloaded().then(flush)

  const afterPending = (proceed) => (timers.size > 0 ? settle().then(proceed) : proceed())

  async function holding(task) {
    const reload = task()
    reloads.add(reload)
    try {
      return await reload
    } finally {
      reloads.delete(reload)
    }
  }

  function scheduleEdited(tabs, previousTabs) {
    const before = byId(previousTabs)
    tabs.forEach((tab) => {
      const was = before.get(tab.id)
      if (was && was.request !== tab.request && !isDocumentTab(tab)) scheduleAutoSave(tab.id)
    })
  }

  function forgiveMended(state) {
    const lookup = savedLookup(state)
    failures.forEach((_, tabId) => {
      const tab = state.tabs.find((candidate) => candidate.id === tabId)
      if (!tab || !isDirty(tab, lookup)) forgive(tabId)
    })
  }

  ctx.onStart(() => {
    const stopWatching = appStore.subscribe((state, previous) => {
      if (state.activeTabId !== previous.activeTabId) runAutoSave(previous.activeTabId)
      if (state.tabs !== previous.tabs && getPreferences().autoSave) scheduleEdited(state.tabs, previous.tabs)
      if (failures.size > 0) forgiveMended(state)
    })
    window.addEventListener('pagehide', flush)
    const stopLeaving = onLeaveWorkspace({ save: settle })
    return async () => {
      stopWatching()
      stopLeaving()
      window.removeEventListener('pagehide', flush)
      await flush()
      failures.forEach((_, tabId) => forgive(tabId))
    }
  })

  return { saveAll, afterPending, holding }
}
