import { omit } from '../dataUtils'
import { normalizeRequest } from '../request/request'
import { callsOf, compactCall, keptResponseIds, totalCallsOf } from '../response/callHistory'
import { createKeptResponses } from '../response/keptResponses'
import { historyIdentityOf } from '../tree/historyIdentity'
import { TAB_CALLS } from '../response/responseTabs'
import { HISTORY_TEXT } from '../tree/sidebarText'
import { pastRequestOf, requestAfterPast, sentFields } from '../response/pastRequest'
import { WORKSPACE_ACTIONS_TEXT as TEXT } from '../workspaceActionsText'

const DESTRUCTIVE = 'destructive'

export function createHistoryActions({ backend, store, tabById }) {
  let removal = { noticeId: '', items: [] }

  const pendingRemovals = () => (store().notice?.id === removal.noticeId ? removal.items : [])

  const keptResponses = createKeptResponses(backend, () => keptResponseIds(pendingRemovals().map(({ entry }) => entry)))

  const savedRequestOf = (entry) => {
    const saved = entry.requestId && store().requests.find((request) => request.id === entry.requestId)
    return saved && historyIdentityOf(normalizeRequest(saved)) === historyIdentityOf(entry) ? saved : null
  }

  const openHistoryEntry = ({ requestId, ...rest }, call = null) => {
    const entry = omit(rest, 'statusCode', 'noResponse', 'calls')
    const saved = savedRequestOf({ ...entry, requestId })
    if (saved) store().openRequestTab(saved)
    else store().openRequestTab({ ...entry, id: '', timestamp: '' }, { historyId: entry.id })
    store().patchTab(store().activeTabId, { keptChoice: call?.responseId ? { key: call.responseId } : null })
  }

  const openHistoryCalls = (entry) => {
    openHistoryEntry(entry)
    store().showResponseTab(store().activeTabId, TAB_CALLS)
  }

  const removalMessage = (items) => {
    if (items.every(({ isWhole }) => isWhole)) return HISTORY_TEXT.deletedEntries(items.length)
    return HISTORY_TEXT.deletedCalls(items.reduce((total, { entry }) => total + callsOf(entry).length, 0))
  }

  const restoreRemovals = (items) => {
    items.forEach(({ entry }) => store().restoreHistoryEntry(entry))
    store().dismissNotice()
  }

  const announceRemoval = (item) => {
    const items = [...pendingRemovals(), item]
    store().showNotice(removalMessage(items), () => restoreRemovals(items))
    removal = { noticeId: store().notice.id, items }
  }

  const undoHistoryRemoval = () => {
    const items = pendingRemovals()
    if (items.length === 0) return false
    restoreRemovals(items)
    return true
  }

  function removeHistoryEntry(id) {
    const entry = store().requestHistory.find((candidate) => candidate.id === id)
    if (!entry) return
    store().deleteHistoryItem(id)
    announceRemoval({ entry, isWhole: true })
  }

  function removeHistoryCall(id, position) {
    const entry = store().requestHistory.find((candidate) => candidate.id === id)
    const call = entry && callsOf(entry)[position]
    if (!call) return
    store().deleteHistoryCall(id, position)
    announceRemoval({ entry: { ...entry, calls: [compactCall(call)] }, isWhole: false })
  }

  function clearHistory() {
    const entryCount = store().requestHistory.length
    if (entryCount === 0) return
    store().showConfirm(
      TEXT.clearHistory,
      TEXT.clearHistoryMessage(entryCount, totalCallsOf(store().requestHistory)),
      () => {
        store().clearHistory()
        keptResponses.prune(true)
      },
      null,
      DESTRUCTIVE,
      TEXT.clear,
    )
  }

  const showPastRequest = (tabId, past) => {
    const tab = tabById(tabId)
    if (!tab || !past.request) return
    const shown = sentFields(past)
    store().updateTabRequest(tabId, shown)
    store().patchTab(tabId, { pastRequest: pastRequestOf(tab, shown), isPreview: tab.isPreview })
  }

  const leavePastRequest = (tabId) => {
    const tab = tabById(tabId)
    if (!tab?.pastRequest) return
    const request = requestAfterPast(tab)
    if (request !== tab.request) store().updateTabRequest(tabId, request)
    store().patchTab(tabId, { pastRequest: null, isPreview: tab.isPreview })
  }

  return {
    keptResponses,
    openHistoryEntry,
    openHistoryCalls,
    removeHistoryEntry,
    removeHistoryCall,
    undoHistoryRemoval,
    clearHistory,
    showPastRequest,
    leavePastRequest,
    forgetKeptResponse: (responseId) => store().forgetKeptResponse(responseId),
  }
}
