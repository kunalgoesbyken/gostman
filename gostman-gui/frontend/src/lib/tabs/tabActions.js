import { copyToClipboard } from '../../hooks/useClipboardCopy'
import { isGrpcRequest } from '../grpc/grpc'
import { requestAfterPast } from '../response/pastRequest'
import { withInheritance } from '../request/inheritance'
import { isMcpRequest } from '../mcp/mcp'
import { getPreferences } from '../appearance/preferences'
import { isRequestDirty } from '../request/requestChanges'
import { tabsToClose } from './tabOrder'
import { TAB_TEXT } from '../tree/treeText'
import { FLOW_TEXT } from '../flows/flowsText'
import { isDocumentTab, isFlowTab, isSpecTab, useAppStore, variableTextFor } from '../../store/appStore'

const DESTRUCTIVE = 'destructive'

const store = () => useAppStore.getState()

const savedFor = (tab) => store().requests.find((request) => request.id === tab.request.id)

export function createTabActions(backend, attempt, cancelTab, flows, specs, saves) {
  function isDirty(tab) {
    if (isFlowTab(tab)) return flows.isDirty(tab)
    if (isSpecTab(tab)) return specs.isDirty(tab)
    return isRequestDirty(requestAfterPast(tab), savedFor(tab))
  }

  const closeAll = (tabs) => {
    tabs.forEach(cancelTab)
    tabs.filter(isFlowTab).forEach((tab) => flows.discard(tab.id))
    store().closeTabs(tabs.map((tab) => tab.id))
  }

  function closeMany(tabs) {
    const unsaved = tabs.filter(isDirty)
    if (unsaved.length === 0 || !getPreferences().confirmCloseTab) {
      closeAll(tabs)
      return
    }
    store().showConfirm(
      TAB_TEXT.closeTabsTitle,
      TAB_TEXT.closeTabsMessage(unsaved.length),
      () => closeAll(tabs),
      null,
      DESTRUCTIVE,
      TAB_TEXT.discard,
    )
  }

  const closeGroup = (tabId, scope) => saves.afterPending(() => {
    const targets = tabsToClose(store().tabs, tabId, scope, (tab) => !isDirty(tab))
    if (targets.length > 0) closeMany(targets)
  })

  const canCopyCurl = (request) => !isGrpcRequest(request) && !isMcpRequest(request)

  async function copyCurlOf(request) {
    if (!canCopyCurl(request)) throw new Error(TAB_TEXT.noCurl)
    const prepared = await backend.prepare(withInheritance(store(), request), variableTextFor(store(), request))
    const { curlOptionsOf, generateAllSnippets } = await import('../codegen/codeGenerator')
    if (!(await copyToClipboard(generateAllSnippets(prepared, curlOptionsOf(request)).curl))) throw new Error(TAB_TEXT.noClipboard)
    store().showNotice(TAB_TEXT.curlCopied)
  }

  const copyRequestCurl = attempt(TAB_TEXT.curlFailed, copyCurlOf)

  const copyCurl = attempt(TAB_TEXT.curlFailed, async (tabId) => {
    const tab = store().tabs.find((candidate) => candidate.id === tabId)
    if (isFlowTab(tab)) throw new Error(FLOW_TEXT.noCurl)
    if (isSpecTab(tab) || !tab) throw new Error(TAB_TEXT.noCurl)
    await copyCurlOf(tab.request)
  })

  const reveal = (tabId) => {
    const tab = store().tabs.find((candidate) => candidate.id === tabId)
    if (tab && savedFor(tab)) store().revealRequest(tab.request.id)
  }

  return {
    closeOthers: (tabId) => closeGroup(tabId, 'others'),
    closeRight: (tabId) => closeGroup(tabId, 'right'),
    closeSaved: () => closeGroup(store().activeTabId, 'saved'),
    cancel: (tabId) => cancelTab(store().tabs.find((tab) => tab.id === tabId)),
    pin: (tabId) => store().pinTab(tabId),
    pinActive: () => store().pinTab(store().activeTabId),
    toggleBeside: (tabId) => store().setBesideTab(store().besideTabId === tabId ? '' : tabId),
    step: (tabId, step) => store().stepTab(tabId, step),
    reorder: (tabId, targetId, place) => store().moveTab(tabId, targetId, place),
    reveal,
    copyCurl,
    copyRequestCurl,
    canCopyCurl,
    canReveal: (tab) => !isDocumentTab(tab) && Boolean(savedFor(tab)),
  }
}
