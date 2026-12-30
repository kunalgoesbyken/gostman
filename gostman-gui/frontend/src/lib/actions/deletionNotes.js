import { linksTo } from '../request/links'
import { requestsOfFlow } from '../flows/flowRequests'
import { KIND_FOLDER } from '../monitors/monitorRecord'
import { useMonitorStore } from '../monitors/monitorSession'
import { LINK_TEXT } from '../tree/treeText'
import { WORKSPACE_ACTIONS_TEXT as TEXT } from '../workspaceActionsText'

export const joinedNotes = (...notes) => notes.filter(Boolean).join(' ')

export function linkNote(store, ids, alsoDeleted = []) {
  const deleting = new Set([...ids, ...alsoDeleted])
  const count = linksTo(store().requests, ids).filter((link) => !deleting.has(link.id)).length
  return count > 0 ? LINK_TEXT.deleteNote(count) : ''
}

export function usedNote(store, requestIds, folderIds) {
  const deleting = new Set(requestIds)
  const state = store()
  const usedByFlow = deleting.size > 0 && state.flows.some((flow) => requestsOfFlow(flow, state).some((request) => deleting.has(request.id)))
  const watched = useMonitorStore.getState().monitors.some((monitor) => monitor.kind === KIND_FOLDER && folderIds.includes(monitor.targetId))
  return usedByFlow || watched ? TEXT.deleteUsedNote : ''
}
