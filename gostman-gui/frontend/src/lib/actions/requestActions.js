import { getPreferences } from '../appearance/preferences'
import { isUntouchedRequest, normalizeRequest } from '../request/request'
import { nameOnFirstSave } from '../request/requestName'
import { isRequestDirty } from '../request/requestChanges'
import { requestAfterPast } from '../response/pastRequest'
import { tabTitle } from '../tabs/tabDisplay'
import { forgetKept, keepRequests, offerUndo } from '../tree/trashSession'
import { isFlowTab, isSpecTab } from '../../store/selectors'
import { focusAddressSoon } from '../shell/panes'
import { filePathsIn, withoutActiveContent } from '../secrets/activeContent'
import { CURL_FILES_TEXT } from '../request/requestBarText'
import { fileReadsParts } from '../data/importText'
import { localizedText } from '../data/localized'
import { DIALOG_TEXT } from '../shell/dialogText'
import { WORKSPACE_ACTIONS_TEXT as TEXT } from '../workspaceActionsText'
import { joinedNotes, linkNote } from './deletionNotes'

const DESTRUCTIVE = 'destructive'

const turns = new Map()

function inTurn(key, task) {
  const run = (turns.get(key) ?? Promise.resolve()).then(task)
  const turn = run.catch(() => {})
  turns.set(key, turn)
  turn.then(() => {
    if (turns.get(key) === turn) turns.delete(key)
  })
  return run
}

export function createRequestActions(ctx) {
  const { backend, store, activeTab, tabById, attempt, promptForName, cancelTab } = ctx

  const writeTab = (tabId) => inTurn(tabId, async () => {
    const tab = tabById(tabId)
    if (!tab) return null
    const { request } = tab
    const saved = await backend.saveRequest(normalizeRequest({ ...request, name: nameOnFirstSave(request) }))
    store().upsertRequest(saved)
    if (!request.id) store().updateTabRequest(tabId, { id: saved.id, name: saved.name })
    store().patchTab(tabId, { pastRequest: null, isPreview: false })
    return saved
  })

  async function saveTab(tabId) {
    const saved = await writeTab(tabId)
    if (saved) store().showNotice(TEXT.saved(saved.name))
  }

  const saveRequestTab = attempt(TEXT.saveFailed, () => saveTab(activeTab().id))

  function save() {
    const tab = activeTab()
    if (isFlowTab(tab)) return ctx.flows.save(tab.id)
    if (isSpecTab(tab)) return ctx.specs.save(tab.id)
    return saveRequestTab()
  }

  async function updateSavedRequest(request, changes) {
    const saved = await backend.saveRequest(normalizeRequest({ ...request, ...changes }))
    store().upsertRequest(saved)
    store().patchOpenRequest(saved.id, changes)
  }

  const duplicateRequest = attempt(TEXT.duplicateFailed, async (request) => {
    const copy = { ...request, id: '', timestamp: '', sortOrder: 0, name: TEXT.copyName(request.name) }
    store().upsertRequest(await backend.saveRequest(normalizeRequest(copy)))
  })

  const removeRequest = attempt(TEXT.deleteRequestFailed, async (id) => {
    const request = store().requests.find((candidate) => candidate.id === id)
    const kept = request ? await keepRequests([request]) : []
    try {
      await backend.deleteRequests([id])
    } catch (error) {
      await forgetKept(kept)
      throw error
    }
    store().removeRequest(id)
    if (kept.length > 0) offerUndo(kept)
  })

  const setRequestTags = attempt(TEXT.tagsFailed, (request, tags) => updateSavedRequest(request, { tags }))

  function renameRequest(request) {
    const rename = attempt(TEXT.renameRequestFailed, (name) => updateSavedRequest(request, { name }))
    promptForName(TEXT.renameRequest, TEXT.requestName, request.name, rename)
  }

  function deleteRequest(request) {
    store().showConfirm(
      TEXT.deleteRequest,
      joinedNotes(TEXT.deleteRequestMessage(request.name), linkNote(store, [request.id])),
      () => removeRequest(request.id),
      null,
      DESTRUCTIVE,
    )
  }

  const undoCurl = (tabId, replaced, filled) => () => {
    store().dismissNotice()
    if (tabById(tabId)?.request === filled) store().patchTab(tabId, replaced)
    else store().showNotice(TEXT.curlUndoStale)
  }

  const curlNotes = (notices) => notices.map((notice) => localizedText(notice, ''))

  const fillFromCurl = (tabId, parsed, leftOut, notices) => {
    const tab = tabById(tabId)
    if (!tab) return
    const { id, name, folderId, extractors, examples: kept } = tab.request
    const replaced = { request: tab.request, isPreview: tab.isPreview, formValues: tab.formValues }
    store().updateTabRequest(tabId, { ...parsed, id, name, folderId, extractors, examples: kept })
    const undo = undoCurl(tabId, replaced, tabById(tabId).request)
    const notes = curlNotes(notices)
    if (leftOut > 0) store().showNotice(joinedNotes(TEXT.curlMore(leftOut), ...notes), undo, { label: TEXT.curlImportAll, run: () => store().openImportDialog() })
    else store().showNotice(joinedNotes(TEXT.curlReplaced, ...notes), undo)
  }

  const askAboutCurlFiles = (tabId, parsed, paths, leftOut, notices) => store().showConfirm(
    CURL_FILES_TEXT.title,
    [CURL_FILES_TEXT.message, ...fileReadsParts(paths)],
    () => fillFromCurl(tabId, parsed, leftOut, notices),
    null,
    'outline',
    CURL_FILES_TEXT.withThem,
    { text: CURL_FILES_TEXT.withoutThem, run: () => fillFromCurl(tabId, withoutActiveContent(parsed), leftOut, notices) },
  )

  const pasteCurl = attempt(TEXT.curlFailed, async (text) => {
    const tabId = activeTab().id
    const { request, notices = [], others = 0 } = await backend.parseCurl(text)
    const parsed = normalizeRequest(request)
    const paths = filePathsIn([parsed])
    if (paths.length > 0) askAboutCurlFiles(tabId, parsed, paths, others, notices)
    else fillFromCurl(tabId, parsed, others, notices)
  })

  const openNewRequest = (folderId = '') => {
    const waiting = store().tabs.find((tab) => !tab.response && (tab.request.folderId || '') === folderId && isUntouchedRequest(tab.request))
    if (waiting) store().setActiveTab(waiting.id)
    else store().newTab(folderId)
    focusAddressSoon()
  }

  function closeNow(tabId) {
    const { tabs, requests } = store()
    const tab = tabs.find((candidate) => candidate.id === tabId)
    if (!tab) return
    const close = () => {
      cancelTab(tab)
      store().closeTab(tabId)
    }
    if (isFlowTab(tab)) {
      if (getPreferences().confirmCloseTab) ctx.flows.close(tabId, close)
      else {
        ctx.flows.discard(tabId)
        close()
      }
      return
    }
    if (isSpecTab(tab)) {
      if (getPreferences().confirmCloseTab) ctx.specs.close(tabId, close)
      else close()
      return
    }
    const saved = requests.find((request) => request.id === tab.request.id)
    if (!getPreferences().confirmCloseTab || !isRequestDirty(requestAfterPast(tab), saved)) {
      close()
      return
    }
    const saveAndClose = attempt(TEXT.saveFailed, async () => {
      ctx.history.leavePastRequest(tabId)
      await saveTab(tabId)
      close()
    })
    store().showConfirm(
      TEXT.closeTab,
      TEXT.closeTabMessage(tabTitle(tab)),
      close,
      null,
      DESTRUCTIVE,
      TEXT.dontSave,
      { text: DIALOG_TEXT.save, run: saveAndClose },
    )
  }

  const closeTab = (tabId) => ctx.saves.afterPending(() => closeNow(tabId))

  return { save, write: writeTab, duplicateRequest, setRequestTags, renameRequest, deleteRequest, pasteCurl, openNewRequest, closeTab }
}
