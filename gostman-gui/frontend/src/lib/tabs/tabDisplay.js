import { TAB_BAR_TEXT } from './tabBarText'
import { requestAfterPast } from '../response/pastRequest'
import { nameOnFirstSave } from '../request/requestName'
import { shownMethod } from '../request/methodLabel'
import { FLOW_TEXT } from '../flows/flowsText'
import { isFlowDirty } from '../flows/edit'
import { isRequestDirty } from '../request/requestChanges'
import { isSpecDirty } from '../specs/specDocument'
import { SPEC_EDITOR_TEXT } from '../specs/specEditorText'

const draftOf = (tab) => tab.flowDraft ?? tab.specDraft

export const tabTitle = (tab, fallback = TAB_BAR_TEXT.untitled) => (draftOf(tab)?.name ?? (nameOnFirstSave(tab.request) || tab.request.url)) || fallback

const generatedName = (request) => nameOnFirstSave({ ...request, id: '', name: '' })

export function tabLabel(tab) {
  const title = tabTitle(tab)
  const { request } = tab
  const prefix = `${request.method} `
  const repeatsBadge = !draftOf(tab) && shownMethod(request) === request.method && title.startsWith(prefix) && title === generatedName(request)
  return repeatsBadge ? title.slice(prefix.length) : title
}

export const tabHint = (tab) => {
  const title = tabTitle(tab)
  if (tab.flowId) return FLOW_TEXT.tabLabel(title)
  if (tab.specId) return SPEC_EDITOR_TEXT.tabLabel({ name: title })
  return tab.request.url ? `${title}\n${tab.request.url}` : title
}

export function isTabDirty(tab, saved) {
  if (tab.flowId) return isFlowDirty(tab.flowDraft, saved)
  if (tab.specId) return isSpecDirty(tab.specDraft, saved)
  return isRequestDirty(requestAfterPast(tab), saved)
}

export function savedForTab(tab, { requests, flows, specs }) {
  if (tab.flowId) return flows.get(tab.flowId)
  if (tab.specId) return specs.get(tab.specId)
  return requests.get(tab.request.id)
}
