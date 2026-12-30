import { create } from 'zustand'
import { devtools, persist } from 'zustand/middleware'
import { mergeCookies, replaceCookie, setCookieSending, withoutCookie } from '../lib/auth/cookies'
import { asArray, isPlainObject, parseJSON } from '../lib/dataUtils'
import { JSON_INDENT, exactEntries, exactObject, stringifyExact } from '../lib/json/exactJson'
import { DATA_TEXT } from '../lib/dataText'
import { DIALOG_TEXT } from '../lib/shell/dialogText'
import { TAB_DRAFTS_KEY, isStorageFull, readSeenVersion, writeSeenVersion } from '../lib/storage/storage'
import { clearSaveFailure, registerRetry, reportSaveFailure } from '../lib/storage/saveHealth'
import { APP_VERSION } from '../lib/appVersion'
import { messageOf } from '../lib/response/responseError'
import { updatedNotice } from '../lib/features/updatedNotice'
import { ENVIRONMENT_TEXT } from '../lib/variables/environmentText'
import { REACH_IDLE } from '../lib/storage/unsavedEdits'
import { DEFAULT_SETTINGS, normalizeSettings } from '../lib/auth/network'
import { AUTH_INHERIT, AUTH_NONE, inheritedAuthLayer, isBlankScope, normalizeFolder, normalizeScopeSettings, updatedScope } from '../lib/request/inheritance'
import { AUTH_OAUTH2, normalizeRequest } from '../lib/request/request'
import { isSameSignIn } from '../lib/auth/oauth'
import { knownSecretPaths, untouchedPaths, withoutAuthSecrets } from '../lib/auth/authSecrets'
import { openableRequest } from '../lib/request/links'
import { VIEW_COLLECTIONS } from '../lib/tree/sidebarViews'
import { LINK_TEXT } from '../lib/tree/treeText'
import { callsOf, compactCall, keptWithin, newestFirst, recordCall } from '../lib/response/callHistory'
import { entryBytes, historyBytes, withinKeptBytes } from '../lib/response/historyBudget'
import { EMPTY_VARIABLES, marksFor, mergeVariables, missingFrom, parseExactVariables, parseVariables } from '../lib/variables/variableMerge'
import { TAB_BODY } from '../lib/response/responseTabs'
import { VIEW_FULL, defaultViewOf, viewOf } from '../lib/request/requestView'
import { normalizeFlow } from '../lib/flows/model'
import { isFlowDirty } from '../lib/flows/edit'
import { isSpecDirty, normalizeSpec } from '../lib/specs/specDocument'
import { isBlankRequest, isRequestDirty } from '../lib/request/requestChanges'
import { rememberResponse } from '../lib/response/responseHistory'
import { requestAfterPast } from '../lib/response/pastRequest'
import { forgetLastResponse, forgetLastResponses, keepLastResponse, lastResponseOf } from '../lib/response/lastResponses'
import { flushPendingEdits } from '../lib/request/pendingEdits'
import { reconcileTabs } from '../lib/tabs/tabReconcile'
import { withoutRestrictedTabResults } from '../lib/tabs/restrictedResults'
import { isRestrictedResponse } from '../lib/response/response'
import { isNarrowViewport, rememberSidebarOpen, rememberedSidebarOpen } from '../lib/shell/layout'
import { reorderTabs, stepTab } from '../lib/tabs/tabOrder'
import { SCOPE_COLLECTION, SCOPE_ENVIRONMENT, SCOPE_GLOBAL, SCOPE_SESSION } from '../lib/scripting/scopes'
import { withSecretMarks } from '../lib/variables/variableScopes'
import { currentFormValues } from '../lib/variables/variablesForm'
import { choiceFor, isScoped, joinedEnvironment, keptChoices, startsSharedList, variableHolderFor } from '../lib/variables/environmentScope'
import { isWelcomeDismissed, rememberWelcomeDismissed } from '../lib/features/welcome'
import { rememberSteps, rememberedSteps } from '../lib/features/onboarding'
import { NO_WORKSPACE, enterWorkspace, leaveWorkspace, persistableSessions, restoreSessions } from './workspaceSessions'
import { createDialogSlice, selectIsDialogOpen } from './dialogSlice'
import { createRunSlice } from './runSlice'
import { contextFolderId, environmentFor, findActiveEnvironment, isFlowTab, isSameCall, isSpecTab, onceFor, selectActiveTab } from './selectors'

const DEFAULT_REQUEST_PANEL = 'params'
const TAB_ID_PREFIX = 'tab-'

const DRAFTS_SAVE_KEY = 'tabDrafts'

const persistenceFailureMessage = (error) => (isStorageFull(error) ? DATA_TEXT.tabsNotStored(error.room) : messageOf(error))


const MAX_CLOSED_TABS = 10

const sidebarViewChange = (view) => ({ sidebarViewRequest: { view, nonce: Date.now() }, isSidebarOpen: true })

function initialSeenVersion() {
  const stored = readSeenVersion()
  if (stored) return stored
  writeSeenVersion(APP_VERSION)
  return APP_VERSION
}

const createId = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

function createTab(id, request, isPreview = false, historyId = '') {
  const normalized = normalizeRequest(request)
  const last = lastResponseOf(normalized.id)
  return { id, request: normalized, isPreview, historyId, pendingId: null, response: last?.response ?? null, responses: last ? [last] : [], bodyDrafts: {}, view: defaultViewOf(normalized), formValues: {} }
}

const createFlowTab = (id, flow) => ({ ...createTab(id), flowId: flow.id, flowDraft: normalizeFlow(flow) })

const createSpecTab = (id, spec) => ({ ...createTab(id), specId: spec.id, specDraft: normalizeSpec(spec) })

const isReusableTab = (tab) => !isFlowTab(tab) && !isSpecTab(tab) && isBlankRequest(tab.request) && tab.pendingId === null

const flowWithId = (flows, id) => flows.find((flow) => flow.id === id)

const specWithId = (specs, id) => specs.find((spec) => spec.id === id)

const refreshDocumentTabs = ({ isTab, idOf, draftKey, lookup, isDirty }) => (tabs, before, after) => tabs.map((tab) => {
  const current = isTab(tab) && lookup(after, idOf(tab))
  if (!current) return tab
  const previous = lookup(before, idOf(tab))
  if (!previous) return tab
  if (!isDirty(tab[draftKey], previous)) return { ...tab, [draftKey]: current, diskChange: null }
  const changedUnderDraft = isDirty(current, previous)
  return { ...tab, diskChange: isDirty(tab[draftKey], current) && (changedUnderDraft || tab.diskChange) ? current : null }
})

const refreshFlowTabs = refreshDocumentTabs({ isTab: isFlowTab, idOf: (tab) => tab.flowId, draftKey: 'flowDraft', lookup: flowWithId, isDirty: isFlowDirty })

const refreshSpecTabs = refreshDocumentTabs({ isTab: isSpecTab, idOf: (tab) => tab.specId, draftKey: 'specDraft', lookup: specWithId, isDirty: isSpecDirty })

const FIRST_TAB = createTab(`${TAB_ID_PREFIX}1`)

const savedLookups = new WeakMap()

const savedLookup = (requests) => {
  if (!savedLookups.has(requests)) savedLookups.set(requests, new Map(requests.map((request) => [request.id, request])))
  return savedLookups.get(requests)
}

const persistedTabs = new WeakMap()

const persistedTabOf = (saved) => ({ id, request: editor, pastRequest, isPreview, historyId, vanished, flowId, flowDraft, specId, specDraft, view, formValues, strippedAuth }) => {
  if (flowId) return { id, flowId, flowDraft, request: {} }
  if (specId) return { id, specId, specDraft, request: {} }
  const request = requestAfterPast({ request: editor, pastRequest })
  const baseline = (request.id && saved.get(request.id)) || vanished
  const { auth, paths } = withoutAuthSecrets(request.auth)
  const stripped = [...new Set([...knownSecretPaths(strippedAuth), ...paths])]
  return {
    id, isPreview, historyId, view, formValues,
    isSaved: Boolean(baseline) && !isRequestDirty(request, baseline),
    request: { ...request, auth, examples: '' },
    ...(stripped.length > 0 && { strippedAuth: stripped }),
  }
}

const persistableTab = (requests) => {
  if (!persistedTabs.has(requests)) persistedTabs.set(requests, new WeakMap())
  const outputs = persistedTabs.get(requests)
  const persisted = persistedTabOf(savedLookup(requests))
  return (tab) => {
    if (!outputs.has(tab)) outputs.set(tab, persisted(tab))
    return outputs.get(tab)
  }
}

const restoreTab = ({ id, request, isPreview, historyId, isSaved, flowId, flowDraft, specId, specDraft, view, formValues, strippedAuth }) => {
  if (flowId) return createFlowTab(id, { ...flowDraft, id: flowId })
  if (specId) return createSpecTab(id, { ...specDraft, id: specId })
  const created = createTab(id, request, isPreview === true, typeof historyId === 'string' ? historyId : '')
  const stripped = knownSecretPaths(strippedAuth)
  const tab = { ...created, view: viewOf({ ...created, view }), formValues: isPlainObject(formValues) ? formValues : {}, ...(stripped.length > 0 && { strippedAuth: stripped }) }
  return isSaved === true ? { ...tab, vanished: tab.request } : tab
}

const restoreTabs = (tabs) => {
  const restorable = asArray(tabs).filter((tab) => tab?.id && tab.request)
  return restorable.length > 0 ? restorable.map(restoreTab) : [FIRST_TAB]
}

const nextIdAfter = (tabs) => 1 + tabs.reduce((highest, tab) => {
  const number = Number(String(tab.id).replace(TAB_ID_PREFIX, ''))
  return Number.isInteger(number) && number > highest ? number : highest
}, 0)

const mapTab = (state, tabId, update) => ({
  tabs: state.tabs.map((tab) => (tab.id === tabId ? update(tab) : tab)),
})

const mapTabRequests = (tabs, update) => tabs.map((tab) => ({ ...tab, request: update(tab.request) }))

const withSavedExamples = (tabs, requests) => {
  const examplesOf = new Map(requests.map((request) => [request.id, request.examples]))
  return mapTabRequests(tabs, (request) => (
    request.id && examplesOf.has(request.id) ? { ...request, examples: examplesOf.get(request.id) } : request
  ))
}

const startingAuth = (state, folderId) => {
  const source = inheritedAuthLayer(state, folderId)
  return source && source.settings.auth.type !== AUTH_NONE ? { auth: { type: AUTH_INHERIT } } : {}
}

const withStartingAuth = (tabs, state) => tabs.map((tab) => {
  const { auth } = tab === FIRST_TAB ? startingAuth(state, tab.request.folderId) : {}
  return auth ? createTab(tab.id, { ...tab.request, auth }) : tab
})

const appendTab = (state, request, isPreview = false, historyId = '') => {
  const tab = createTab(`${TAB_ID_PREFIX}${state.nextTabId}`, request, isPreview, historyId)
  return { tabs: [...state.tabs, tab], activeTabId: tab.id, nextTabId: state.nextTabId + 1 }
}

const tabsWithDocument = (state, isHolder, createDocumentTab) => {
  const holder = state.tabs.find(isHolder)
  if (holder) return { activeTabId: holder.id }
  const active = selectActiveTab(state)
  if (isReusableTab(active)) return mapTab(state, active.id, (tab) => createDocumentTab(tab.id))
  const tab = createDocumentTab(`${TAB_ID_PREFIX}${state.nextTabId}`)
  return { tabs: [...state.tabs, tab], activeTabId: tab.id, nextTabId: state.nextTabId + 1 }
}

const tabsWithFlow = (state, flow) => tabsWithDocument(state, (tab) => tab.flowId === flow.id, (id) => createFlowTab(id, flow))

const tabsWithSpec = (state, spec) => tabsWithDocument(state, (tab) => tab.specId === spec.id, (id) => createSpecTab(id, spec))

export const DEFAULT_ENVIRONMENT_ID = 'default'

export const createEnvironment = (name, variables = EMPTY_VARIABLES, folderId = '') => ({
  id: createId('env'), name, variables, color: '', extends: '', meta: EMPTY_VARIABLES, folderId, protected: false,
})

const ENVIRONMENT_LISTS = {
  collection: { list: 'environments', active: 'activeEnvironmentId' },
  global: { list: 'globalEnvironments', active: 'activeGlobalEnvironmentId' },
}

const isUsableEnvironment = (environment) => Boolean(environment?.id)

const withoutExtending = (environments, id) => environments.map((environment) => (
  environment.extends === id ? { ...environment, extends: '' } : environment
))

const NO_PROCESS_ENV = Object.freeze({ names: [], values: {} })

const restoreProcessEnv = (raw) => (
  isPlainObject(raw?.values)
    ? { names: asArray(raw.names).filter((name) => typeof name === 'string'), values: Object.fromEntries(Object.entries(raw.values).filter(([, value]) => typeof value === 'string')) }
    : NO_PROCESS_ENV
)

const restoreEnvironments = (data) => {
  const environments = asArray(data.environments).filter((environment) => environment?.id)
  return environments.length > 0
    ? environments
    : [{ ...createEnvironment(ENVIRONMENT_TEXT.defaultName, data.variables || EMPTY_VARIABLES), id: DEFAULT_ENVIRONMENT_ID }]
}

const NO_SECRET_GAPS = {}

const restoreSecretGaps = (raw) => (isPlainObject(raw) ? raw : NO_SECRET_GAPS)

const mapEnvironment = (state, id, update) => ({
  environments: state.environments.map((environment) => (environment.id === id ? update(environment) : environment)),
})

const isEnvironment = (value) => (
  isPlainObject(value) && typeof value.id === 'string' && typeof value.name === 'string' && typeof value.variables === 'string'
)

const environmentExtras = ({ color, meta, protected: isProtected }) => ({
  color: typeof color === 'string' ? color : '',
  protected: isProtected === true,
  meta: typeof meta === 'string' ? meta : EMPTY_VARIABLES,
})

const hasEntries = (value) => isPlainObject(value) && Object.keys(value).length > 0

const mergedValues = (existing, changes) => (
  Object.fromEntries(Object.entries({ ...existing, ...changes }).filter(([, value]) => value !== null))
)

const withoutNames = (values, names) => Object.fromEntries(Object.entries(values).filter(([name]) => !names.includes(name)))

const namesWithValues = (values) => Object.keys(values).filter((name) => values[name] !== null)

const mergedExactValues = (existing, changes) => (
  exactObject([...new Map([...exactEntries(existing), ...Object.entries(changes)])].filter(([, value]) => value !== null))
)

const mergedVariablesText = (text, changes) => {
  const current = parseExactVariables(text || EMPTY_VARIABLES)
  return isPlainObject(current) ? stringifyExact(mergedExactValues(current, changes), JSON_INDENT) : null
}

function withGlobalWrites(state, changes) {
  const active = state.globalEnvironments.find((environment) => environment.id === state.activeGlobalEnvironmentId)
  const target = active || createEnvironment(ENVIRONMENT_TEXT.scriptGlobals)
  const variables = mergedVariablesText(target.variables, changes)
  if (variables === null) return {}
  const updated = { ...target, variables }
  if (!active) return { globalEnvironments: [...state.globalEnvironments, updated], activeGlobalEnvironmentId: updated.id }
  return { globalEnvironments: state.globalEnvironments.map((environment) => (environment.id === active.id ? updated : environment)) }
}

function withCollectionWrites(state, changes, folderId = '') {
  const holder = variableHolderFor(state.folders, folderId)
  const collectionVariables = mergedVariablesText(holder ? holder.collectionVariables : state.collectionVariables, changes)
  if (collectionVariables === null) return {}
  if (!holder) return { collectionVariables }
  return { folders: state.folders.map((folder) => (folder.id === holder.id ? { ...folder, collectionVariables } : folder)) }
}

const isBlankEnvironment = (environment) => {
  const variables = environment ? parseVariables(environment.variables || EMPTY_VARIABLES) : {}
  return isPlainObject(variables) && Object.keys(variables).length === 0
}

const withUnusedId = (environment, environments) => {
  const isUnused = environment.id !== '' && environments.every((existing) => existing.id !== environment.id)
  return isUnused ? environment : { ...environment, id: createId('env') }
}

const movedOutOf = (folderId, parentId) => (request) => (
  request.folderId === folderId ? { ...request, folderId: parentId } : request
)

const withoutRequestId = (id) => (request) => (request.id === id ? { ...request, id: '' } : request)

const withoutKeys = (record, keys) => Object.fromEntries(Object.entries(record).filter(([key]) => !keys.has(key)))

const rehomedTo = (folderId, parentId) => (environment) => (environment.folderId === folderId ? { ...environment, folderId: parentId } : environment)

const isReplaceable = (tab) => tab.pendingId === null && tab.isPreview

const openedFromHistory = (tab, historyId) => tab.historyId === historyId && !tab.request.id

const tabsWithOpened = (state, request, preview, historyId) => {
  const holder = request.id
    ? state.tabs.find((tab) => tab.request.id === request.id)
    : historyId && state.tabs.find((tab) => openedFromHistory(tab, historyId))
  if (holder) return { activeTabId: holder.id, ...(preview || !holder.isPreview ? {} : mapTab(state, holder.id, (tab) => ({ ...tab, isPreview: false }))) }
  const active = selectActiveTab(state)
  if (isReusableTab(active)) return mapTab(state, active.id, (tab) => createTab(tab.id, request, preview, historyId))
  const replaceable = preview && state.tabs.find(isReplaceable)
  if (!replaceable) return appendTab(state, request, preview, historyId)
  return { ...mapTab(state, replaceable.id, (tab) => createTab(tab.id, request, true, historyId)), activeTabId: replaceable.id }
}

const withoutTabs = (state, closing) => {
  const closingIds = new Set(closing.map((tab) => tab.id))
  const remaining = state.tabs.filter((tab) => !closingIds.has(tab.id))
  const remembered = closing.filter((tab) => !isFlowTab(tab) && !isSpecTab(tab) && !isBlankRequest(tab.request)).map((tab) => tab.request)
  const closedTabs = [...remembered.reverse(), ...state.closedTabs].slice(0, MAX_CLOSED_TABS)
  if (remaining.length === 0) return { ...appendTab({ ...state, tabs: remaining }, {}), closedTabs }
  if (!closingIds.has(state.activeTabId)) return { tabs: remaining, closedTabs }
  const survivors = state.tabs.slice(0, state.tabs.findIndex((tab) => tab.id === state.activeTabId)).filter((tab) => !closingIds.has(tab.id))
  const next = survivors[survivors.length - 1] || remaining[0]
  return { tabs: remaining, closedTabs, activeTabId: next.id }
}

const historyStatus = (value) => (Number.isSafeInteger(value) && value > 0 ? value : 0)

const historyEntry = (raw) => ({ ...normalizeRequest(raw), statusCode: historyStatus(raw?.statusCode), noResponse: raw?.noResponse === true, calls: callsOf(raw).map(compactCall), requestId: typeof raw?.requestId === 'string' ? raw.requestId : '' })

function withCalls(entry, calls) {
  const sorted = newestFirst(calls)
  const [latest] = sorted
  return { ...entry, calls: sorted.map(compactCall), timestamp: latest.at, statusCode: latest.statusCode, noResponse: latest.noResponse }
}

const timeOfEntry = (entry) => Date.parse(entry.timestamp)

const byTime = (history) => [...history].sort((first, second) => (timeOfEntry(second) || 0) - (timeOfEntry(first) || 0))

const isSentElsewhere = (entry) => entry.calls.length > 0 && entry.calls.every((call) => call.source)

function withinEntryLimit(history, { entries, bytes }, added) {
  let count = history.length - entries
  let size = historyBytes(history) - bytes
  if (count <= 0 && size <= 0) return history
  const dropped = new Set()
  const drop = (index) => {
    dropped.add(index)
    count -= 1
    size -= entryBytes(history[index])
  }
  const isRoom = () => count <= 0 && size <= 0
  const isDroppable = (index) => history[index] !== added && !dropped.has(index)
  for (let index = history.length - 1; index >= 0 && !isRoom(); index -= 1) {
    if (isDroppable(index) && entryBytes(history[index]) > bytes) drop(index)
  }
  for (let index = history.length - 1; index >= 0 && !isRoom(); index -= 1) {
    if (isDroppable(index) && isSentElsewhere(history[index])) drop(index)
  }
  for (let index = history.length - 1; index >= 0 && !isRoom(); index -= 1) {
    if (isDroppable(index)) drop(index)
  }
  return history.filter((_, index) => !dropped.has(index))
}

function placedByTime(history, entry) {
  const time = timeOfEntry(entry)
  const index = history.findIndex((other) => timeOfEntry(other) < time)
  return index < 0 ? [...history, entry] : [...history.slice(0, index), entry, ...history.slice(index)]
}

const WRITE_DELAY_MS = 400
const WRITE_MAX_WAIT_MS = 5000
const DAMAGED_SUFFIX = '.damaged'
const pendingWrites = new Map()
let writeTimer = 0
let oldestWriteAt = 0

let draftSource = null
let draftsRestored = null
let draftsFailure = null

let queuedState = null
let isDiscarded = false

const TABS_OPEN = '"tabs":['
const tabJsons = new WeakMap()

const tabJson = (tab) => {
  if (!tabJsons.has(tab)) tabJsons.set(tab, JSON.stringify(tab))
  return tabJsons.get(tab)
}

const serialize = (value) => {
  const tabs = value.state?.tabs
  if (!Array.isArray(tabs)) return JSON.stringify(value)
  const skeleton = JSON.stringify({ ...value, state: { ...value.state, tabs: [] } })
  const at = skeleton.indexOf(`${TABS_OPEN}]`) + TABS_OPEN.length
  return skeleton.slice(0, at) + tabs.map(tabJson).join(',') + skeleton.slice(at)
}

const reportStorageFailure = (error) => reportSaveFailure(DRAFTS_SAVE_KEY, persistenceFailureMessage(error))

const failedWrite = (error) => {
  queuedState = null
  reportStorageFailure(error)
}

const savedWrite = () => clearSaveFailure(DRAFTS_SAVE_KEY)

function flushWrites() {
  flushPendingEdits()
  clearTimeout(writeTimer)
  oldestWriteAt = 0
  const writes = [...pendingWrites].map(([name, value]) => draftSource.write(name, serialize(value)).then(savedWrite, failedWrite))
  pendingWrites.clear()
  return Promise.all(writes)
}

export const flushPendingWrites = flushWrites

window.addEventListener('pagehide', flushWrites)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushWrites()
})

const guardedStorage = {
  getItem: async (name) => {
    const text = await draftSource.read(name)
    const parsed = parseJSON(text ?? '', null)
    if (parsed === null && text) await draftSource.write(`${name}${DAMAGED_SUFFIX}`, text).catch(reportStorageFailure)
    return parsed
  },
  setItem: (name, value) => {
    if (isDiscarded || !useAppStore.persist.hasHydrated() || value.state === queuedState) return
    queuedState = value.state
    pendingWrites.set(name, value)
    const now = Date.now()
    oldestWriteAt ||= now
    clearTimeout(writeTimer)
    writeTimer = setTimeout(flushWrites, Math.min(WRITE_DELAY_MS, oldestWriteAt + WRITE_MAX_WAIT_MS - now))
  },
  removeItem: (name) => {
    isDiscarded = true
    queuedState = null
    pendingWrites.delete(name)
    for (const key of [name, `${name}${DAMAGED_SUFFIX}`]) draftSource?.remove(key).catch(reportStorageFailure)
  },
}

const partialize = onceFor(
  (state) => [state.tabs, state.requests, state.isRestricted, state.specLinks, state.environmentChoices, state.activeTabId, state.nextTabId, state.workspaceSessions],
  (state) => ({
    tabs: state.tabs.map(persistableTab(state.requests)),
    isRestricted: state.isRestricted,
    specLinks: state.specLinks,
    environmentChoices: state.environmentChoices,
    activeTabId: state.activeTabId,
    nextTabId: state.nextTabId,
    workspaceSessions: persistableSessions(state.workspaceSessions, persistableTab),
  }),
)

export const useAppStore = create(
  devtools(
    persist(
      (set, get) => ({
        ...createDialogSlice(set, get, initialSeenVersion()),
        ...createRunSlice(set),
        hydrated: false,
        loadCount: 0,
        reachState: REACH_IDLE,
        secretGaps: NO_SECRET_GAPS,
        isRestricted: false,
        requests: [],
        folders: [],
        flows: [],
        specs: [],
        requestHistory: [],
        cookies: [],
        settings: DEFAULT_SETTINGS,
        environments: [],
        activeEnvironmentId: '',
        environmentChoices: {},
        globalEnvironments: [],
        activeGlobalEnvironmentId: '',
        collectionVariables: EMPTY_VARIABLES,
        collectionVariablesMeta: '',
        sessionVariables: {},
        collectionSettings: normalizeScopeSettings(),
        dotEnv: {},
        processEnv: NO_PROCESS_ENV,
        sharedOrder: false,
        secretConnections: null,
        tabs: [FIRST_TAB],
        activeTabId: FIRST_TAB.id,
        nextTabId: 2,
        workspaceStatus: NO_WORKSPACE,
        workspaceSessions: {},
        welcomeVisible: !isWelcomeDismissed(),
        welcomeDismissed: isWelcomeDismissed(),
        onboardingSteps: rememberedSteps(),
        sidebarViewRequest: null,
        requestPanel: DEFAULT_REQUEST_PANEL,
        globalSearch: { nonce: 0, query: '' },
        responseJump: null,
        isSidebarOpen: rememberedSidebarOpen(),
        closedTabs: [],
        specLinks: {},
        besideTabId: '',
        treeClipboard: null,
        notice: updatedNotice(readSeenVersion()),
        revealTarget: null,

        hydrate: (data) => set((state) => {
          const environments = restoreEnvironments(data)
          const requests = asArray(data.requests).map(normalizeRequest)
          const hasActive = environments.some((environment) => environment.id === data.activeEnvironmentId)
          const folders = asArray(data.folders).map(normalizeFolder)
          const flows = asArray(data.flows).map(normalizeFlow)
          const specs = asArray(data.specs).map(normalizeSpec)
          const loaded = withStartingAuth(state.tabs, { ...state, folders, collectionSettings: normalizeScopeSettings(data.collectionSettings) })
          const reconciled = withSavedExamples(reconcileTabs(loaded, state.requests, requests, folders, state.isRestricted), requests)
          const tabs = data.restricted ? reconciled : withoutRestrictedTabResults(reconciled)
          return {
            hydrated: true,
            loadCount: state.loadCount + 1,
            secretGaps: restoreSecretGaps(data.secretGaps),
            isRestricted: Boolean(data.restricted),
            requests,
            folders,
            flows,
            specs,
            tabs: refreshSpecTabs(refreshFlowTabs(tabs, state.flows, flows), state.specs, specs),
            requestHistory: byTime(asArray(data.history).map(historyEntry)),
            cookies: mergeCookies(asArray(data.cookies), []),
            settings: normalizeSettings(data.settings),
            environments,
            activeEnvironmentId: hasActive ? data.activeEnvironmentId : environments[0].id,
            globalEnvironments: asArray(data.globals).filter(isUsableEnvironment),
            activeGlobalEnvironmentId: data.activeGlobalId || '',
            collectionVariables: data.collectionVariables || EMPTY_VARIABLES,
            collectionVariablesMeta: data.collectionVariablesMeta || '',
            collectionSettings: normalizeScopeSettings(data.collectionSettings),
            dotEnv: isPlainObject(data.dotEnv) ? data.dotEnv : {},
            processEnv: restoreProcessEnv(data.processEnv),
            sharedOrder: data.sharedOrder === true,
          }
        }),

        suspendPersistence: () => set({ hydrated: false }),
        setReachState: (reachState) => set({ reachState }),
        enterWorkspace: (status) => set((state) => enterWorkspace(state, status, () => ({
          tabs: [FIRST_TAB], activeTabId: FIRST_TAB.id, nextTabId: 2, requests: [],
        }))),
        showWelcome: () => set((state) => ({ ...appendTab(state, {}), welcomeVisible: true, commandPaletteOpen: false })),
        hideWelcome: () => {
          rememberWelcomeDismissed()
          set({ welcomeVisible: false, welcomeDismissed: true })
        },
        closeWelcome: () => set({ welcomeVisible: false }),
        completeOnboardingStep: (id) => {
          const steps = get().onboardingSteps
          if (steps.includes(id)) return
          const updated = [...steps, id]
          rememberSteps(updated)
          set({ onboardingSteps: updated })
        },
        requestSidebarView: (view) => set(sidebarViewChange(view)),
        adoptWorkspaceStatus: (status) => set({ workspaceStatus: status }),
        leaveWorkspace: (path) => {
          forgetLastResponses()
          set((state) => leaveWorkspace(state, path))
        },
        setProcessEnv: (processEnv) => set({ processEnv: restoreProcessEnv(processEnv) }),
        liftRestriction: () => set((state) => ({ isRestricted: false, tabs: withoutRestrictedTabResults(state.tabs) })),
        setSecretConnections: (secretConnections) => set({ secretConnections }),

        upsertRequests: (requests) => set((state) => {
          const byId = new Map(state.requests.map((request) => [request.id, request]))
          requests.forEach((request) => byId.set(request.id, normalizeRequest(request)))
          return { requests: Array.from(byId.values()) }
        }),
        upsertRequest: (request) => get().upsertRequests([request]),
        removeRequest: (id) => set((state) => ({
          requests: state.requests.filter((request) => request.id !== id),
          tabs: mapTabRequests(state.tabs, withoutRequestId(id)),
        })),
        renewRequestToken: (id, signIn, token) => set((state) => {
          const isRenewed = ({ id: requestId, auth }) => requestId === id && auth.type === AUTH_OAUTH2 && isSameSignIn(auth.oauth2, signIn)
          const withToken = (request) => (isRenewed(request) ? { ...request, auth: { ...request.auth, oauth2: { ...request.auth.oauth2, ...token } } } : request)
          return { requests: state.requests.map(withToken), tabs: mapTabRequests(state.tabs, withToken) }
        }),
        patchOpenRequest: (id, changes) => set((state) => ({
          tabs: mapTabRequests(state.tabs, (request) => (request.id === id ? { ...request, ...changes } : request)),
        })),
        resolveDiskChange: (tabId, loadsDisk) => set((state) => mapTab(state, tabId, (tab) => {
          if (!loadsDisk || !tab.diskChange) return { ...tab, diskChange: null }
          if (isFlowTab(tab)) return { ...tab, flowDraft: tab.diskChange, diskChange: null }
          if (isSpecTab(tab)) return { ...tab, specDraft: tab.diskChange, diskChange: null }
          return { ...tab, request: tab.diskChange, formValues: currentFormValues(tab.formValues, tab.diskChange.vars), bodyDrafts: {}, diskChange: null }
        })),

        addFolder: (name, parentId = '') => set((state) => ({
          folders: [
            ...state.folders.map((folder) => (folder.id === parentId ? { ...folder, isOpen: true } : folder)),
            normalizeFolder({ id: createId('folder'), name, isOpen: true, parentId }),
          ],
        })),
        renameFolder: (folderId, name) => set((state) => ({
          folders: state.folders.map((folder) => (folder.id === folderId ? { ...folder, name } : folder)),
        })),
        mergeFolders: (folders) => set((state) => {
          const byId = new Map(state.folders.map((folder) => [folder.id, folder]))
          folders.forEach((folder) => byId.set(folder.id, normalizeFolder(folder)))
          return { folders: Array.from(byId.values()) }
        }),
        deleteFolder: (folderId) => set((state) => {
          const parentId = state.folders.find((folder) => folder.id === folderId)?.parentId || ''
          const moveToParent = movedOutOf(folderId, parentId)
          const removed = new Set([folderId])
          return {
            folders: state.folders
              .filter((folder) => folder.id !== folderId)
              .map((folder) => (folder.parentId === folderId ? { ...folder, parentId } : folder)),
            requests: state.requests.map(moveToParent),
            tabs: mapTabRequests(state.tabs, moveToParent),
            environments: state.environments.map(rehomedTo(folderId, parentId)),
            specLinks: withoutKeys(state.specLinks, removed),
            environmentChoices: withoutKeys(state.environmentChoices, removed),
          }
        }),
        deleteFolderTree: (folderIds, requestIds) => set((state) => {
          const folders = new Set(folderIds)
          const requests = new Set(requestIds)
          const environments = restoreEnvironments({ environments: state.environments.filter((environment) => !folders.has(environment.folderId)) })
          const kept = new Set(environments.map((environment) => environment.id))
          return {
            folders: state.folders.filter((folder) => !folders.has(folder.id)),
            requests: state.requests.filter((request) => !requests.has(request.id)),
            tabs: mapTabRequests(state.tabs, (request) => ({
              ...request,
              id: requests.has(request.id) ? '' : request.id,
              folderId: folders.has(request.folderId) ? '' : request.folderId,
            })),
            environments,
            activeEnvironmentId: environments.some((environment) => environment.id === state.activeEnvironmentId) ? state.activeEnvironmentId : '',
            specLinks: withoutKeys(state.specLinks, folders),
            environmentChoices: Object.fromEntries(Object.entries(state.environmentChoices).filter(([folderId, id]) => !folders.has(folderId) && kept.has(id))),
          }
        }),
        patchFolders: (patches) => set((state) => {
          const byId = new Map(patches.map((patch) => [patch.id, patch]))
          return { folders: state.folders.map((folder) => (byId.has(folder.id) ? { ...folder, ...byId.get(folder.id) } : folder)) }
        }),
        addFolders: (folders) => set((state) => {
          const taken = new Set(state.folders.map((folder) => folder.id))
          const additions = folders.filter((folder) => !taken.has(folder.id)).map(normalizeFolder)
          return { folders: [...state.folders, ...additions] }
        }),
        removeFolders: (folderIds) => set((state) => {
          const removed = new Set(folderIds)
          return { folders: state.folders.filter((folder) => !removed.has(folder.id)) }
        }),
        removeRequests: (ids) => set((state) => {
          const removed = new Set(ids)
          return {
            requests: state.requests.filter((request) => !removed.has(request.id)),
            tabs: mapTabRequests(state.tabs, (request) => (removed.has(request.id) ? { ...request, id: '' } : request)),
          }
        }),
        setFlows: (flows) => set({ flows }),
        setSpecs: (specs) => set({ specs }),
        openSpecTab: (spec) => set((state) => ({ ...tabsWithSpec(state, spec), isSidebarOpen: state.isSidebarOpen && !isNarrowViewport() })),
        updateSpecDraft: (tabId, specDraft) => set((state) => mapTab(state, tabId, (tab) => ({ ...tab, specDraft }))),
        replaceSpecTab: (tabId, spec) => set((state) => mapTab(state, tabId, (tab) => ({ ...tab, specId: spec.id, specDraft: spec }))),
        openFlowTab: (flow) => set((state) => ({ ...tabsWithFlow(state, flow), isSidebarOpen: state.isSidebarOpen && !isNarrowViewport() })),
        updateFlowDraft: (tabId, flowDraft) => set((state) => mapTab(state, tabId, (tab) => ({ ...tab, flowDraft }))),
        renameFlowTabs: (flowId, name) => set((state) => ({
          tabs: state.tabs.map((tab) => (tab.flowId === flowId ? { ...tab, flowDraft: { ...tab.flowDraft, name } } : tab)),
        })),
        setTreeClipboard: (treeClipboard) => set({ treeClipboard }),
        markSharedOrder: () => set({ sharedOrder: true }),
        showNotice: (message, undo = null, action = null, isError = false) => set({ notice: { id: createId('notice'), message, undo, action, isError } }),
        dismissNotice: () => set({ notice: null }),
        revealRequest: (requestId) => set((state) => {
          const parents = new Map(state.folders.map((folder) => [folder.id, folder.parentId]))
          const ancestors = new Set()
          for (let id = state.requests.find((request) => request.id === requestId)?.folderId; parents.has(id) && !ancestors.has(id); id = parents.get(id)) ancestors.add(id)
          return {
            ...sidebarViewChange(VIEW_COLLECTIONS),
            folders: state.folders.map((folder) => (ancestors.has(folder.id) && !folder.isOpen ? { ...folder, isOpen: true } : folder)),
            revealTarget: { requestId },
          }
        }),
        clearRevealTarget: () => set({ revealTarget: null }),
        toggleFolder: (folderId) => set((state) => ({
          folders: state.folders.map((folder) => (folder.id === folderId ? { ...folder, isOpen: !folder.isOpen } : folder)),
        })),
        collapseFolders: () => set((state) => (state.folders.some((folder) => folder.isOpen)
          ? { folders: state.folders.map((folder) => (folder.isOpen ? { ...folder, isOpen: false } : folder)) }
          : state)),

        addToHistory: (request, call, limits) => set((state) => {
          const { statusCode, noResponse, at: timestamp } = call
          const entry = { ...historyEntry({ ...request, statusCode, noResponse, calls: [], requestId: request.id || '' }), examples: '', id: createId('hist'), timestamp }
          const others = state.requestHistory.filter((existing) => !isSameCall(existing, entry))
          const sameCalls = state.requestHistory.filter((existing) => isSameCall(existing, entry))
          const replaced = new Set(sameCalls.map((existing) => existing.id))
          const earlier = sameCalls.flatMap((existing) => callsOf(existing))
          if (call.responseId && earlier.some((existing) => existing.responseId === call.responseId)) return state
          const placed = withCalls(entry, keptWithin(recordCall(earlier, call, limits.calls), limits.responses))
          const tabs = replaced.size === 0 ? state.tabs : state.tabs.map((tab) => (replaced.has(tab.historyId) ? { ...tab, historyId: entry.id } : tab))
          return { requestHistory: withinKeptBytes(withinEntryLimit(placedByTime(others, placed), limits, placed), limits.keptBytes), tabs }
        }),
        deleteHistoryItem: (id) => set((state) => ({ requestHistory: state.requestHistory.filter((entry) => entry.id !== id) })),
        deleteHistoryCall: (id, position) => set((state) => {
          const entry = state.requestHistory.find((candidate) => candidate.id === id)
          if (!entry) return state
          const others = state.requestHistory.filter((candidate) => candidate !== entry)
          const remaining = callsOf(entry).filter((_, index) => index !== position)
          return { requestHistory: remaining.length === 0 ? others : placedByTime(others, withCalls(entry, remaining)) }
        }),
        restoreHistoryEntry: (entry) => set((state) => {
          const existing = state.requestHistory.find((candidate) => isSameCall(candidate, entry))
          const others = state.requestHistory.filter((candidate) => candidate !== existing)
          const calls = existing ? [...callsOf(existing), ...callsOf(entry)] : callsOf(entry)
          return { requestHistory: placedByTime(others, withCalls(existing || entry, calls)) }
        }),
        clearHistory: () => set({ requestHistory: [] }),
        forgetKeptResponse: (responseId) => set((state) => ({
          requestHistory: state.requestHistory.map((entry) => (
            entry.calls.some((call) => call.responseId === responseId)
              ? { ...entry, calls: callsOf(entry).map((call) => (call.responseId === responseId ? { ...call, responseId: '' } : call)).map(compactCall) }
              : entry
          )),
        })),

        storeCookies: (received) => set((state) => (
          received.length > 0 ? { cookies: mergeCookies(state.cookies, received) } : state
        )),
        saveCookie: (cookie, previous) => set((state) => ({
          cookies: previous ? replaceCookie(state.cookies, previous, cookie) : mergeCookies(state.cookies, [cookie]),
        })),
        setCookieSending: (cookie, isSending) => set((state) => ({ cookies: setCookieSending(state.cookies, cookie, isSending) })),
        removeCookie: (cookie) => set((state) => ({ cookies: withoutCookie(state.cookies, cookie) })),
        clearCookies: () => set({ cookies: [] }),
        setSettings: (settings) => set({ settings }),

        setActiveTab: (tabId) => set({ activeTabId: tabId }),
        setBesideTab: (tabId) => set({ besideTabId: tabId }),
        newTab: (folderId = '') => set((state) => appendTab(state, { folderId, ...startingAuth(state, folderId) })),
        openRequestTab: (request, { preview = false, historyId = '' } = {}) => {
          const { request: opened, problem } = openableRequest(request, get().requests)
          if (problem) {
            get().showAlert(LINK_TEXT.openFailed, problem, DIALOG_TEXT.ok, 'warning')
            return
          }
          set((state) => ({
            ...tabsWithOpened(state, opened, preview, historyId),
            isSidebarOpen: state.isSidebarOpen && !isNarrowViewport(),
          }))
        },
        pinTab: (tabId) => set((state) => mapTab(state, tabId, (tab) => (tab.isPreview ? { ...tab, isPreview: false } : tab))),
        moveTab: (tabId, targetId, place) => set((state) => ({ tabs: reorderTabs(state.tabs, tabId, targetId, place) })),
        stepTab: (tabId, step) => set((state) => ({ tabs: stepTab(state.tabs, tabId, step) })),
        closeTabs: (tabIds) => set((state) => {
          const closing = state.tabs.filter((tab) => tabIds.includes(tab.id))
          return closing.length === 0 ? state : withoutTabs(state, closing)
        }),
        closeTab: (tabId) => get().closeTabs([tabId]),
        reopenClosedTab: () => set((state) => {
          if (state.closedTabs.length === 0) return state
          const [request, ...closedTabs] = state.closedTabs
          const active = selectActiveTab(state)
          const opened = isReusableTab(active) ? { ...mapTab(state, active.id, (tab) => createTab(tab.id, request)) } : appendTab(state, request)
          return { ...opened, closedTabs }
        }),
        cycleTab: (step) => set((state) => {
          const index = state.tabs.findIndex((tab) => tab.id === state.activeTabId)
          const next = state.tabs[(index + step + state.tabs.length) % state.tabs.length]
          return { activeTabId: next.id }
        }),
        activateTabAt: (position) => set((state) => {
          const tab = position === 9 ? state.tabs[state.tabs.length - 1] : state.tabs[position - 1]
          return tab ? { activeTabId: tab.id } : state
        }),
        updateTabRequest: (tabId, updates) => set((state) => (
          mapTab(state, tabId, (tab) => ({
            ...tab,
            isPreview: false,
            request: { ...tab.request, ...updates },
            ...(tab.strippedAuth && Object.hasOwn(updates, 'auth') && { strippedAuth: untouchedPaths(tab.strippedAuth, tab.request.auth, updates.auth) }),
            ...(Object.hasOwn(updates, 'vars') && { formValues: currentFormValues(tab.formValues, updates.vars) }),
          }))
        )),
        updateActiveRequest: (updates) => get().updateTabRequest(get().activeTabId, updates),
        setActiveBodyDrafts: (bodyDrafts) => set((state) => (
          mapTab(state, state.activeTabId, (tab) => ({ ...tab, bodyDrafts }))
        )),
        startTabRequest: (tabId, pendingId) => set((state) => (
          mapTab(state, tabId, (tab) => ({ ...tab, pendingId, pendingAt: Date.now(), receiving: null }))
        )),
        receiveTabResponse: (tabId, pendingId, receiving) => set((state) => (
          mapTab(state, tabId, (tab) => (tab.pendingId === pendingId ? { ...tab, receiving } : tab))
        )),
        finishTabRequest: (tabId, pendingId, response, outcome = {}, sentRequest = null) => set((state) => (
          mapTab(state, tabId, (tab) => {
            if (tab.pendingId !== pendingId) return tab
            const responses = rememberResponse(tab.responses, response, Date.now(), sentRequest)
            if (responses[0]?.response === response && !isRestrictedResponse(response)) keepLastResponse(tab.request.id, responses[0])
            return { ...tab, ...outcome, pendingId: null, receiving: null, response, responses }
          })
        )),
        clearTabResponse: (tabId) => set((state) => (
          mapTab(state, tabId, (tab) => {
            forgetLastResponse(tab.request.id)
            return { ...tab, pendingId: null, receiving: null, response: null, responses: [], tests: undefined, extraction: undefined, keptChoice: undefined }
          })
        )),
        markKeptResponse: (tabId, response, responseId) => set((state) => (
          mapTab(state, tabId, (tab) => {
            const responses = tab.responses.map((entry) => (entry.response === response ? { ...entry, responseId } : entry))
            if (responses[0]?.response === response) keepLastResponse(tab.request.id, responses[0])
            return { ...tab, responses }
          })
        )),
        patchTab: (tabId, patch) => set((state) => mapTab(state, tabId, (tab) => ({ ...tab, ...patch }))),
        setTabFormValue: (tabId, name, entry) => set((state) => (
          mapTab(state, tabId, (tab) => ({ ...tab, isPreview: false, formValues: { ...tab.formValues, [name]: entry } }))
        )),
        resetTabForm: (tabId) => set((state) => mapTab(state, tabId, (tab) => ({ ...tab, formValues: {}, formAttempt: 0 }))),
        markFormAttempt: (tabId) => set((state) => mapTab(state, tabId, (tab) => ({ ...tab, formAttempt: (tab.formAttempt || 0) + 1 }))),
        setRequestPanel: (requestPanel) => set({ requestPanel }),
        openEditorPanel: (tabId, requestPanel) => set((state) => ({ requestPanel, ...mapTab(state, tabId, (tab) => ({ ...tab, view: VIEW_FULL })) })),

        toggleSidebar: () => set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),
        openGlobalSearch: (query = '') => set((state) => ({ isSidebarOpen: true, globalSearch: { nonce: state.globalSearch.nonce + 1, query } })),
        jumpToResponse: (tabId, query) => set({ activeTabId: tabId, responseJump: { tabId, query, tab: TAB_BODY } }),
        showResponseTab: (tabId, tab) => set({ activeTabId: tabId, responseJump: { tabId, query: '', tab } }),
        compareResponses: (tabId) => set({ activeTabId: tabId, responseJump: { tabId, query: '', tab: null, compare: true } }),
        settleResponseJump: (jump) => set((state) => (state.responseJump === jump ? { responseJump: null } : state)),
        closeSidebar: () => set({ isSidebarOpen: false }),
        setSpecLink: (folderId, link) => set((state) => ({ specLinks: { ...state.specLinks, [folderId]: link } })),
        removeSpecLink: (folderId) => set((state) => ({ specLinks: withoutKeys(state.specLinks, new Set([folderId])) })),

        setActiveEnvironment: (id) => set((state) => choiceFor(state, contextFolderId(state), id)),
        updateEnvironment: (scope, id, patch) => set((state) => {
          const { list } = ENVIRONMENT_LISTS[scope]
          const updated = state[list].map((environment) => (environment.id === id ? { ...environment, ...patch } : environment))
          if (scope === SCOPE_GLOBAL || !Object.hasOwn(patch, 'folderId')) return { [list]: updated }
          const inUse = findActiveEnvironment(state)
          const moved = { [list]: updated, ...(inUse && choiceFor({ ...state, environments: updated }, contextFolderId(state), inUse.id)) }
          return { ...moved, environmentChoices: keptChoices(state, { ...state, ...moved }) }
        }),
        addEnvironmentTo: (scope, environment) => set((state) => {
          const { list, active } = ENVIRONMENT_LISTS[scope]
          const environments = [...state[list], environment]
          if (scope === SCOPE_GLOBAL) return { [list]: environments, ...(state[list].length === 0 && { [active]: environment.id }) }
          return {
            [list]: environments,
            environmentChoices: keptChoices(state, { ...state, environments }),
            ...(startsSharedList(state, environment) && { [active]: environment.id }),
          }
        }),
        setEnvironmentChoice: (folderId, environmentId) => set((state) => ({ environmentChoices: { ...state.environmentChoices, [folderId]: environmentId } })),
        restoreActiveEnvironment: (scope, environment) => set((state) => (
          scope === SCOPE_GLOBAL ? { activeGlobalEnvironmentId: environment.id } : choiceFor(state, environment.folderId || '', environment.id)
        )),
        removeEnvironmentFrom: (scope, id) => set((state) => {
          const { list, active } = ENVIRONMENT_LISTS[scope]
          const remaining = withoutExtending(state[list].filter((environment) => environment.id !== id), id)
          return { [list]: remaining, [active]: state[active] === id ? remaining[0]?.id || '' : state[active] }
        }),
        setActiveEnvironmentIn: (scope, id) => (scope === SCOPE_GLOBAL ? set({ activeGlobalEnvironmentId: id }) : get().setActiveEnvironment(id)),
        setCollectionVariables: (collectionVariables, collectionVariablesMeta) => set({ collectionVariables, collectionVariablesMeta }),
        mergeCollectionVariables: (additions, meta = '') => {
          if (!isPlainObject(additions) || Object.keys(additions).length === 0) return true
          const current = parseVariables(get().collectionVariables || EMPTY_VARIABLES)
          const added = isPlainObject(current) ? missingFrom(current, additions) : additions
          const merged = withCollectionWrites(get(), added)
          if (!Object.hasOwn(merged, 'collectionVariables')) return false
          set({ ...merged, collectionVariablesMeta: withSecretMarks(get().collectionVariablesMeta, meta, Object.keys(added)) })
          return true
        },
        updateScopeSettings: (folderId, patch) => set((state) => updatedScope(state, folderId, patch)),
        adoptCollectionSettings: (incoming) => set((state) => (isBlankScope(state.collectionSettings) ? { collectionSettings: normalizeScopeSettings(incoming) } : state)),
        setActiveVariables: (variables, request) => set((state) => (
          mapEnvironment(state, environmentFor(state, request)?.id, (environment) => ({ ...environment, variables }))
        )),
        mergeActiveVariables: (additions, request) => {
          if (!isPlainObject(additions) || Object.keys(additions).length === 0) return true
          const existing = parseExactVariables(environmentFor(get(), request)?.variables ?? EMPTY_VARIABLES)
          if (!isPlainObject(existing)) return false
          get().setActiveVariables(stringifyExact(mergedExactValues(existing, additions), JSON_INDENT), request)
          return true
        },
        storeSessionVariables: (changes, forgotten = []) => set((state) => ({
          sessionVariables: mergedValues(withoutNames(state.sessionVariables, forgotten), changes),
        })),
        clearSessionVariables: () => set({ sessionVariables: {} }),
        applyVariableWrites: (writes, request) => {
          const persistent = [SCOPE_ENVIRONMENT, SCOPE_COLLECTION, SCOPE_GLOBAL].filter((scope) => hasEntries(writes?.[scope]))
          if (persistent.length === 0 && !hasEntries(writes?.[SCOPE_SESSION])) return true
          const saved = !persistent.includes(SCOPE_ENVIRONMENT) || get().mergeActiveVariables(writes[SCOPE_ENVIRONMENT], request)
          if (persistent.includes(SCOPE_COLLECTION)) set((state) => withCollectionWrites(state, writes[SCOPE_COLLECTION], contextFolderId(state, request)))
          if (persistent.includes(SCOPE_GLOBAL)) set((state) => withGlobalWrites(state, writes[SCOPE_GLOBAL]))
          get().storeSessionVariables(writes[SCOPE_SESSION] || {}, persistent.flatMap((scope) => namesWithValues(writes[scope])))
          return saved
        },
        markVaultSecrets: (names, request) => set((state) => mapEnvironment(state, environmentFor(state, request)?.id, (environment) => ({
          ...environment,
          meta: withSecretMarks(environment.meta || EMPTY_VARIABLES, JSON.stringify(Object.fromEntries(names.map((name) => [name, { secret: true }]))), names),
        }))),
        mergeEnvironments: (incoming, scope = 'collection', { keepActive = false } = {}) => {
          const { list, active } = ENVIRONMENT_LISTS[scope]
          const environments = [...get()[list]]
          const skippedNames = []
          const joinedNames = []
          const placed = new Map()
          const added = []
          const { folders } = get()
          for (const candidate of asArray(incoming).filter(isEnvironment)) {
            const { id, name, variables, color, meta, extends: parent, protected: isProtected } = candidate
            const folderId = scope === SCOPE_GLOBAL || typeof candidate.folderId !== 'string' ? '' : candidate.folderId
            const index = environments.indexOf(joinedEnvironment(environments, { name, folderId }, folders))
            const merged = index === -1 ? variables : mergeVariables(environments[index].variables, variables)
            if (merged === null) skippedNames.push(name)
            else if (index === -1) {
              const environment = withUnusedId({ ...createEnvironment(name, variables, folderId), id, ...environmentExtras({ color, meta, protected: isProtected }) }, environments)
              environments.push(environment)
              added.push([environment, parent])
              placed.set(id, environment.id)
            } else {
              const existing = environments[index]
              const addedNames = Object.keys(missingFrom(parseVariables(existing.variables || EMPTY_VARIABLES), parseVariables(variables)))
              const joinedMeta = mergeVariables(existing.meta || EMPTY_VARIABLES, marksFor(environmentExtras({ meta }).meta, addedNames))
              environments[index] = { ...existing, variables: merged, meta: joinedMeta ?? existing.meta, protected: existing.protected === true || isProtected === true }
              placed.set(id, existing.id)
              if (!isBlankEnvironment(existing)) joinedNames.push(name)
            }
          }
          for (const [environment, parent] of added) environment.extends = placed.get(parent) || ''
          const current = environments.find((environment) => environment.id === get()[active])
          const firstShared = added.map(([environment]) => environment).find((environment) => !isScoped(environment, folders))
          const fallbackId = get()[active] || environments[0]?.id || ''
          const keptId = get()[active] || (get()[list].length === 0 ? fallbackId : '')
          const activeId = keepActive ? keptId : isBlankEnvironment(current) && firstShared ? firstShared.id : fallbackId
          set({ [list]: environments, [active]: activeId })
          return { skipped: skippedNames, joined: joinedNames }
        },
      }),
      {
        name: TAB_DRAFTS_KEY,
        storage: guardedStorage,
        skipHydration: true,
        onRehydrateStorage: () => (_, error) => {
          draftsFailure = error || null
        },
        partialize,
        merge: (persisted, current) => {
          const tabs = restoreTabs(persisted?.tabs)
          const hasActive = tabs.some((tab) => tab.id === persisted?.activeTabId)
          return {
            ...current,
            tabs,
            isRestricted: Boolean(persisted?.isRestricted),
            specLinks: isPlainObject(persisted?.specLinks) ? persisted.specLinks : {},
            environmentChoices: isPlainObject(persisted?.environmentChoices) ? persisted.environmentChoices : {},
            workspaceSessions: restoreSessions(persisted?.workspaceSessions, restoreTabs, nextIdAfter),
            activeTabId: hasActive ? persisted.activeTabId : tabs[0].id,
            nextTabId: Math.max(persisted?.nextTabId || 0, nextIdAfter(tabs)),
          }
        },
      }
    ),
    { name: 'gostman-store', enabled: import.meta.env.DEV }
  )
)

registerRetry(DRAFTS_SAVE_KEY, () => {
  queuedState = null
  useAppStore.setState({})
})

export function restoreTabDrafts(source) {
  draftSource = source
  draftsRestored ||= useAppStore.persist.rehydrate().then(() => {
    if (useAppStore.persist.hasHydrated()) return
    draftsRestored = null
    throw draftsFailure || new Error(DATA_TEXT.tabsUnreadable)
  })
  return draftsRestored
}

useAppStore.subscribe((state, previous) => {
  if (state.isSidebarOpen !== previous.isSidebarOpen) rememberSidebarOpen(state.isSidebarOpen)
  if (state.responseJump && state.activeTabId !== previous.activeTabId && state.responseJump.tabId !== state.activeTabId) useAppStore.setState({ responseJump: null })
})

export {
  environmentFor, environmentForFolder, findActiveEnvironment, isDocumentTab, isFlowTab, isSpecTab, resolvedVariablesFor, scriptLayersFor,
  selectActiveRequestId, selectActiveTab, selectActiveVariables, selectResolvedVariables, selectScriptHosts, selectShowsWelcome, selectTabHistoryEntry, selectVariableMap, variableTextFor,
} from './selectors'

export { selectIsDialogOpen }

export const useActiveTab = () => useAppStore(selectActiveTab)
