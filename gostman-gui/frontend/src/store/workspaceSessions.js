import { omit } from '../lib/dataUtils'
import { requestAfterPast } from '../lib/response/pastRequest'
import { isRequestDirty } from '../lib/request/requestChanges'

const MAX_SESSIONS = 12

export const NO_WORKSPACE = { path: '', name: '', workspaces: [], problems: [], notice: '', unreachable: false }

const withoutPending = (tab) => (tab.pendingId === null ? tab : { ...tab, pendingId: null, receiving: null })

const settledTab = (tab) => withoutPending(tab.pastRequest ? { ...tab, request: requestAfterPast(tab), pastRequest: null } : tab)

const sessionOf = ({ tabs, activeTabId, nextTabId, requests }) => ({ tabs: tabs.map(settledTab), activeTabId, nextTabId, requests })

const holdsEdits = ({ tabs, requests }) => {
  const saved = new Map(requests.map((request) => [request.id, request]))
  return tabs.some((tab) => Boolean(tab.flowId || tab.specId) || isRequestDirty(tab.request, saved.get(tab.request.id) ?? tab.vanished))
}

function newest(sessions) {
  const entries = Object.entries(sessions)
  let excess = entries.length - MAX_SESSIONS
  const kept = []
  for (const entry of entries) {
    if (excess > 0 && !holdsEdits(entry[1])) excess -= 1
    else kept.push(entry)
  }
  return Object.fromEntries(kept)
}

export function enterWorkspace(state, status, freshSession) {
  const from = state.workspaceStatus.path
  if (from === status.path) return { workspaceStatus: status }
  const { [status.path]: restored, ...others } = state.workspaceSessions
  const next = restored || freshSession()
  return {
    workspaceStatus: status,
    workspaceSessions: newest({ ...others, [from]: sessionOf(state) }),
    tabs: next.tabs,
    activeTabId: next.activeTabId,
    nextTabId: next.nextTabId,
    requests: next.requests,
    sessionVariables: {},
  }
}

export function leaveWorkspace(state, path) {
  return { workspaceSessions: omit(state.workspaceSessions, path) }
}

export function persistableSessions(sessions, persistableTab) {
  return Object.fromEntries(Object.entries(sessions).map(([path, session]) => [path, {
    tabs: session.tabs.map(persistableTab(session.requests)),
    activeTabId: session.activeTabId,
    nextTabId: session.nextTabId,
  }]))
}

export function restoreSessions(persisted, restoreTabs, nextIdAfter) {
  if (!persisted || typeof persisted !== 'object') return {}
  return Object.fromEntries(Object.entries(persisted).map(([path, session]) => {
    const tabs = restoreTabs(session?.tabs)
    const hasActive = tabs.some((tab) => tab.id === session?.activeTabId)
    return [path, {
      tabs,
      activeTabId: hasActive ? session.activeTabId : tabs[0].id,
      nextTabId: Math.max(session?.nextTabId || 0, nextIdAfter(tabs)),
      requests: [],
    }]
  }))
}
