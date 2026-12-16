import { TAB_BAR_TEXT } from './tabBarText'
import { requestAfterPast } from '../response/pastRequest'
import { FLOW_TEXT } from '../flows/flowsText'
import { isFlowDirty } from '../flows/edit'
import { isRequestDirty } from '../request/requestChanges'
import { isSpecDirty } from '../specs/specDocument'
import { SPEC_EDITOR_TEXT } from '../specs/specEditorText'

const draftOf = (tab) => tab.flowDraft ?? tab.specDraft

export const tabTitle = (tab) => (draftOf(tab)?.name ?? (tab.request.name || tab.request.url)) || TAB_BAR_TEXT.untitled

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
