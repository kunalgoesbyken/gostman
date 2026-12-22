import { collectionHostsBy } from '../lib/scripting/destinations'
import { resolveLayers, scopeLayers, scriptLayers, variableMap, variableText } from '../lib/variables/variableScopes'
import { chosenEnvironment } from '../lib/variables/environmentScope'
import { normalizeRequest } from '../lib/request/request'
import { HISTORY_IDENTITY_FIELDS } from '../lib/tree/historyIdentity'
import { isBlankRequest } from '../lib/request/requestChanges'

export const isFlowTab = (tab) => Boolean(tab?.flowId)

export const isSpecTab = (tab) => Boolean(tab?.specId)

export const isDocumentTab = (tab) => isFlowTab(tab) || isSpecTab(tab)

export const selectActiveTab = (state) => state.tabs.find((tab) => tab.id === state.activeTabId) || state.tabs[0]

export const contextFolderId = (state, request) => (request || selectActiveTab(state)?.request)?.folderId || ''

export const environmentFor = (state, request) => chosenEnvironment(state, contextFolderId(state, request), request?.givenEnvironmentId)

export const environmentForFolder = (state, folderId) => chosenEnvironment(state, folderId)

export const findActiveEnvironment = (state) => environmentFor(state)

export const isSameCall = (first, second) => HISTORY_IDENTITY_FIELDS.every((field) => first[field] === second[field])

const historyEntries = new Map()

const historyInputs = (request) => [...HISTORY_IDENTITY_FIELDS.map((field) => request[field]), request.queryParams]

export function selectTabHistoryEntry(state, tabId) {
  const tab = state.tabs.find((candidate) => candidate.id === tabId)
  if (!tab) return undefined
  const inputs = historyInputs(tab.request)
  const cached = historyEntries.get(tabId)
  if (cached?.history === state.requestHistory && sameInputs(cached.inputs, inputs)) return cached.entry
  const request = normalizeRequest(tab.request)
  const entry = state.requestHistory.find((candidate) => isSameCall(candidate, request))
  const open = new Set(state.tabs.map((candidate) => candidate.id))
  historyEntries.forEach((_, id) => {
    if (!open.has(id)) historyEntries.delete(id)
  })
  historyEntries.set(tabId, { history: state.requestHistory, inputs, entry })
  return entry
}

const sameInputs = (first, second) => first !== null && first.every((input, index) => Object.is(input, second[index]))

export function onceFor(inputsOf, compute) {
  let lastInputs = null
  let lastValue = null
  return (state) => {
    const inputs = inputsOf(state)
    if (sameInputs(lastInputs, inputs)) return lastValue
    lastInputs = inputs
    lastValue = compute(state)
    return lastValue
  }
}

const scopeInputs = (state) => [
  state.globalEnvironments, state.activeGlobalEnvironmentId, state.collectionVariables, state.collectionVariablesMeta, state.environments,
  state.activeEnvironmentId, state.environmentChoices, state.folders, state.dotEnv, state.processEnv, state.sessionVariables, state.isRestricted,
]

export const selectResolvedVariables = onceFor(
  (state) => {
    const request = selectActiveTab(state)?.request
    return [...scopeInputs(state), request?.folderId, request?.vars]
  },
  (state) => resolveLayers(scopeLayers(state, selectActiveTab(state)?.request)),
)

export const selectVariableMap = onceFor(
  (state) => [selectResolvedVariables(state), state.secretConnections],
  (state) => variableMap(selectResolvedVariables(state), state.secretConnections),
)

export const variableTextFor = (state, request, referenced = {}) => variableText(resolveLayers(scopeLayers(state, request, referenced)))

export const scriptLayersFor = (state, request, referenced = {}) => scriptLayers(scopeLayers(state, request, referenced))

export const selectActiveVariables = (state) => variableText(selectResolvedVariables(state))

function addressVariableText(state) {
  const texts = new Map()
  return (request) => {
    const folderId = request.folderId ?? ''
    if (!texts.has(folderId)) texts.set(folderId, new Map())
    const forFolder = texts.get(folderId)
    if (!forFolder.has(request.vars)) forFolder.set(request.vars, variableTextFor(state, request))
    return forFolder.get(request.vars)
  }
}

export const selectScriptHosts = onceFor(
  (state) => [state.requests, ...scopeInputs(state)],
  (state) => collectionHostsBy(state.requests, addressVariableText(state)),
)

export const resolvedVariablesFor = (state, folderId) => resolveLayers(scopeLayers(state, { folderId }))

export const selectShowsWelcome = (state) => {
  const tab = selectActiveTab(state)
  return state.welcomeVisible && !isDocumentTab(tab) && isBlankRequest(tab.request) && tab.response === null && tab.pendingId === null
}

export const selectActiveRequestId = (state) => selectActiveTab(state).request.id
