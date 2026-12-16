import { textToBase64 } from './base64'
import { createAiActions } from './ai/session'
import {
  TASK_COMMIT, TASK_DOCS, TASK_EXPLAIN, TASK_MOCK, TASK_REQUEST, TASK_SCHEMA, TASK_SCRIPT, TASK_SEARCH, TASK_TESTS,
} from './ai/tasks'
import { createAgentActions } from './agents/agentsSession'
import { createCaptureActions } from './capture/captureSession'
import { createLoadTestActions } from './run/loadTestSession'
import { createNegativeActions } from './run/negativeSession'
import { createMonitorActions } from './monitors/monitorSession'
import { UNAVAILABLE_ERROR, errorMessageOf as messageOf, failureState, failureText as failureOf } from './response/responseError'
import { createExampleActions } from './request/exampleActions'
import { createImporterClient } from './data/importerClient'
import { createScanClient } from './data/scanClient'
import { applyExtractors, createExecutor } from './run/execution'
import { introspectionRequest, readSchema } from './graphql/graphqlSchema'
import { cancelSignIn, clearToken, discoverIssuer, obtainToken } from './auth/oauth'
import { OAUTH_TEXT } from './auth/oauthText'
import { EXECUTION_TEXT } from './run/executionText'
import { DIALOG_TEXT } from './shell/dialogText'
import { WORKSPACE_ACTIONS_TEXT as TEXT } from './workspaceActionsText'
import { isGrpcRequest, serializeProtoFiles } from './grpc/grpc'
import { collectionSettingsTarget, withInheritance } from './request/inheritance'
import { askToRun, needsApproval } from './secrets/localCommands'
import { isLocalCommand, isMcpRequest } from './mcp/mcp'
import { retryStep, signInToMcp } from './mcp/mcpAuth'
import { compareTools, rememberTools } from './mcp/mcpChecks'
import { HAR_FILE_NAME, HAR_MEDIA_TYPE, historyToHar } from './data/harExport'
import { createMockActions } from './mock/mockServer'
import { withoutPassphrases } from './auth/network'
import { EXAMPLE_VARIABLE_NAME } from './variables/variableExample'
import { STEP_CHECK, STEP_EXPLORE, STEP_RUN, STEP_SAVE, STEP_SEND, STEP_VARIABLE } from './features/onboarding'
import { forgetLastResponses } from './response/lastResponses'
import { otherInterface } from './appearance/interfaceModes'
import { getPreferences, updatePreferences } from './appearance/preferences'
import { AUTH_OAUTH2, isUntouchedRequest, normalizeRequest } from './request/request'
import { promptInstall } from './pwa'
import { SAMPLE_REQUEST } from './features/welcome'
import { isRequestDirty } from './request/requestChanges'
import { RESTRICTED_ERROR, bodyBase64, downloadName, mimeType, sentFileName } from './response/response'
import { clientUrl } from './data/sharedLink'
import { NO_TAG_FILTER, createRunner, requestsToRun } from './run/runner'
import { environmentsUsed } from './run/runReport'
import { REPORT_FORMATS } from './run/runReportFormats'
import { coverageOfRun } from './run/runCoverage'
import { createSocketActions, isSocketAddress } from './realtime/socketSessions'
import { createGrpcStreamActions } from './grpc/grpcSessions'
import { TESTS_PANEL } from './request/requestSections'
import { VIEW_VARIABLES, viewOf } from './request/requestView'
import { filledForm, withoutFormGiven } from './variables/variablesForm'
import { withoutBodyComments } from './json/jsonc'
import { createSpecActions } from './specs/specActions'
import { confirmProtected } from './run/protectedGuard'
import { createProcessEnvActions } from './variables/processEnvActions'
import { createStorageActions } from './storage/storageActions'
import { createBackupActions } from './storage/backupActions'
import { createTabActions } from './tabs/tabActions'
import { createTreeActions } from './tree/treeActions'
import { createFlowActions } from './flows/flowActions'
import { createSpecEditorActions } from './specs/specEditorActions'
import { createFeatureActions } from './features/featureActions'
import { MODELESS_WINDOWS } from './shell/dialogWindows'
import { showWindow } from './shell/windowLayers'
import { placedAfterRoot } from './tree/treeMoves'
import { focusAddressSoon } from './shell/panes'
import { ROW_FOLDER, ROW_REQUEST, folderDepth } from './tree/collectionTree'
import { countKinds } from './tree/treeSelection'
import { LINK_TEXT, TREE_TEXT } from './tree/treeText'
import { linksTo } from './request/links'
import { describeCounts } from './data/importCounts'
import { DATA_TEXT } from './dataText'
import { markDataDeleted } from './storage/storage'
import { ACTIVE_IMPORT_TEXT, IMPORT_RESULT_TEXT, IMPORT_TEXT, fileReadsParts } from './data/importText'
import { addingRequests, reportingProgress } from './data/importProgress'
import { withImportedSettings } from './data/importedSettings'
import { notesIn, remark, warningsIn, withoutRemarksOn } from './data/importRemarks'
import { filePathsIn, withoutActiveContent } from './secrets/activeContent'
import { CURL_FILES_TEXT } from './request/requestBarText'
import { countImported } from './data/importSummary'
import { SCOPE_GLOBAL } from './variables/variableScopes'
import { createTrashActions, keepFolder, keepRequest } from './tree/trashSession'
import { csvHeaders } from './response/callDisplay'
import { callsOf, compactCall, keptResponseIds, totalCallsOf } from './response/callHistory'
import { createKeptResponses, historyCallOf, historyLimits } from './response/keptResponses'
import { historyIdentityOf } from './tree/historyIdentity'
import { TAB_CALLS } from './response/responseTabs'
import { HISTORY_TEXT } from './tree/sidebarText'
import { pastRequestOf, requestAfterPast, sentFields } from './response/pastRequest'
import { CALLS_FILE_NAME, CSV_MEDIA_TYPE, callsCsv } from './response/callsCsv'
import { shownUrl } from './shownUrl'
import { environmentForFolder, findActiveEnvironment, isFlowTab, isSpecTab, selectActiveTab, selectActiveVariables, selectResolvedVariables, useAppStore } from '../store/appStore'
import { ownedVariableCount, scopedFolderNames, scopedImport } from './variables/environmentScope'
import { curlCommands } from './request/curlPaste'

const UNRECORDED_ERRORS = ['config', 'script', 'cancelled', RESTRICTED_ERROR, UNAVAILABLE_ERROR]
const EXPORT_TAB = 'export'
const SHARE_TAB = 'share'
const DESTRUCTIVE = 'destructive'

const store = () => useAppStore.getState()
const loadImportExport = () => import('./data/importExport')
const activeTab = () => selectActiveTab(store())
const tabById = (tabId) => store().tabs.find((candidate) => candidate.id === tabId)
const activeVariables = () => selectActiveVariables(store())
const activeEnvironmentId = () => findActiveEnvironment(store())?.id || ''
const warn = (title, error) => store().showAlert(title, failureOf(error), DIALOG_TEXT.ok, 'warning')
const idsOf = (items) => items.map((item) => item.id)

const attempt = (failureTitle, run) => async (...args) => {
  try {
    return await run(...args)
  } catch (error) {
    warn(failureTitle, error)
  }
}

function promptForName(title, message, currentName, onName, confirmText = DIALOG_TEXT.rename) {
  store().showPrompt(title, message, currentName, '', (name) => {
    const trimmed = name?.trim()
    if (trimmed && trimmed !== currentName) onName(trimmed)
  }, confirmText)
}

const joinedNotes = (...notes) => notes.filter(Boolean).join(' ')

function linkNote(ids) {
  const deleting = new Set(ids)
  const count = linksTo(store().requests, ids).filter((link) => !deleting.has(link.id)).length
  return count > 0 ? LINK_TEXT.deleteNote(count) : ''
}

function folderDeletionMessage(folder) {
  const { requests, folders } = store()
  const requestCount = requests.filter((request) => request.folderId === folder.id).length
  const subfolderCount = folders.filter((candidate) => candidate.parentId === folder.id).length
  const parent = folders.find((candidate) => candidate.id === folder.parentId)
  return TEXT.deleteFolderMessage(folder.name, requestCount, subfolderCount, parent ? parent.name : null)
}


let sendSequence = 0
const lastSent = new WeakMap()

export function createWorkspaceActions(backend) {
  const cancelTab = (tab) => {
    if (tab?.pendingId) backend.cancel(tab.pendingId)
  }

  const sockets = createSocketActions(backend)
  const grpcStreams = createGrpcStreamActions(backend)
  const execute = createExecutor(backend)
  const runner = createRunner(backend, execute)
  let negativeRunner = null
  const runNegative = async (plan, options) => {
    if (!negativeRunner) negativeRunner = (await import('./run/negativeRun')).createNegativeRunner(execute)
    return negativeRunner(plan, options)
  }
  const examples = createExampleActions(backend, attempt)
  const mock = createMockActions(backend)
  const capture = createCaptureActions(backend, mock)
  const agents = createAgentActions(backend, { readKept: (id) => keptResponses.read(id) })
  const loadTest = createLoadTestActions(backend)
  const negative = createNegativeActions(runNegative)
  const monitors = createMonitorActions(backend, { execute: createExecutor(backend, { boundWaits: true }) })
  monitors.start()
  const flows = createFlowActions(backend, { attempt, execute, promptForName })

  async function runExtractors(tabId) {
    const tab = tabById(tabId)
    const extraction = tab && await applyExtractors(tab.request, tab.response)
    if (extraction) store().patchTab(tabId, { extraction })
  }

  function setToken(tabId, oauth2) {
    const tab = tabById(tabId)
    if (tab) store().updateTabRequest(tabId, { auth: { ...tab.request.auth, oauth2 } })
  }

  async function getToken() {
    const tab = activeTab()
    const { auth, options } = tab.request
    if (store().isRestricted) {
      store().patchTab(tab.id, { tokenRequest: { isPending: false, error: EXECUTION_TEXT.restricted } })
      return
    }
    store().patchTab(tab.id, { tokenRequest: { isPending: true, error: '' } })
    const onDevice = (device) => store().patchTab(tab.id, { tokenRequest: { isPending: true, error: '', device } })
    try {
      setToken(tab.id, await obtainToken(backend, auth.oauth2, activeVariables(), options, { environmentId: activeEnvironmentId(), onDevice }))
      store().patchTab(tab.id, { tokenRequest: null })
    } catch (error) {
      store().patchTab(tab.id, { tokenRequest: { isPending: false, ...failureState(error) } })
    }
  }

  async function discoverEndpoints() {
    const tab = activeTab()
    const { auth, options } = tab.request
    store().patchTab(tab.id, { tokenRequest: { isPending: true, isDiscovering: true, error: '' } })
    try {
      const oauth2 = await discoverIssuer(backend, auth.oauth2, activeVariables(), options)
      setToken(tab.id, oauth2)
      store().patchTab(tab.id, { tokenRequest: { isPending: false, error: '', notice: OAUTH_TEXT.discovered(oauth2.issuer) } })
    } catch (error) {
      store().patchTab(tab.id, { tokenRequest: { isPending: false, ...failureState(error) } })
    }
  }

  function forgetToken() {
    const tab = activeTab()
    setToken(tab.id, clearToken(tab.request.auth.oauth2))
  }

  async function loadSchema() {
    const tab = activeTab()
    sendSequence += 1
    store().patchTab(tab.id, { schema: { loading: true } })
    const response = await backend.send(`${tab.id}-schema-${sendSequence}`, introspectionRequest(withInheritance(store(), tab.request)), activeVariables())
    store().patchTab(tab.id, { schema: readSchema(response) })
  }

  async function loadGrpcSchema() {
    const tab = activeTab()
    store().patchTab(tab.id, { grpcSchema: { loading: true } })
    try {
      store().patchTab(tab.id, { grpcSchema: await backend.describeGrpc(withInheritance(store(), tab.request), activeVariables()) })
    } catch (error) {
      store().patchTab(tab.id, { grpcSchema: failureState(error) })
    }
  }

  async function mayRunCommand(request) {
    if (!needsApproval(backend, request, activeVariables())) return true
    return askToRun(store().showConfirm, request, activeVariables())
  }

  async function describeMcpServer(tabId) {
    const { request } = tabById(tabId)
    try {
      const catalog = await backend.describeMcp(withInheritance(store(), request), activeVariables())
      const changes = compareTools(catalog)
      if (!changes || changes.firstSeen) rememberTools(catalog)
      return { ...catalog, changes }
    } catch (error) {
      return failureState(error)
    }
  }

  async function loadMcpCatalog() {
    const tab = activeTab()
    if (store().isRestricted && isLocalCommand(tab.request)) {
      store().patchTab(tab.id, { mcpCatalog: { error: EXECUTION_TEXT.restricted } })
      return
    }
    if (!(await mayRunCommand(tab.request))) return
    store().patchTab(tab.id, { mcpCatalog: { loading: true } })
    store().patchTab(tab.id, { mcpCatalog: await describeMcpServer(tab.id) })
  }

  function acceptMcpTools() {
    const tab = activeTab()
    rememberTools(tab.mcpCatalog)
    store().patchTab(tab.id, { mcpCatalog: { ...tab.mcpCatalog, changes: null } })
  }

  async function signInToMcpServer() {
    const tabId = activeTab().id
    const showSteps = (steps, running = true) => {
      if (tabById(tabId)) store().patchTab(tabId, { mcpAuth: { steps, running } })
    }
    if (store().isRestricted) {
      showSteps([{ step: 'probe', outcome: 'failed', detail: EXECUTION_TEXT.restricted }], false)
      return
    }
    showSteps([])
    try {
      const request = withInheritance(store(), tabById(tabId).request)
      const tokenEnvironment = activeEnvironmentId()
      const oauth2 = await signInToMcp(backend, request, activeVariables(), showSteps)
      const steps = tabById(tabId)?.mcpAuth?.steps ?? []
      if (!oauth2 || !tabById(tabId)) {
        showSteps(steps, false)
        return
      }
      store().updateTabRequest(tabId, { auth: { ...tabById(tabId).request.auth, type: AUTH_OAUTH2, oauth2: { ...oauth2, tokenEnvironment } } })
      const catalog = await describeMcpServer(tabId)
      store().patchTab(tabId, { mcpCatalog: catalog })
      showSteps([...steps, retryStep(catalog)], false)
    } catch (error) {
      showSteps([...(tabById(tabId)?.mcpAuth?.steps ?? []), { step: 'probe', outcome: 'failed', detail: messageOf(error) }], false)
    }
  }

  const closeMcpSignIn = () => store().patchTab(activeTab().id, { mcpAuth: null })

  async function setGrpcProtos(files) {
    const tab = activeTab()
    store().updateTabRequest(tab.id, { grpcProtos: serializeProtoFiles(files) })
    if (files.length > 0) {
      await loadGrpcSchema()
      return
    }
    store().patchTab(tab.id, { grpcSchema: null })
  }

  async function send() {
    const tab = activeTab()
    if (isFlowTab(tab)) {
      flows.run(tab.id)
      return
    }
    if (isSpecTab(tab)) return
    if (isSocketAddress(tab.request.url, activeVariables())) {
      sockets.openFromAddressBar(tab.id)
      return
    }
    if (tab.pendingId) return
    const filled = viewOf(tab) === VIEW_VARIABLES ? filledForm(store(), tab.request, tab.formValues) : null
    if (filled && filled.problems.length > 0) {
      store().markFormAttempt(tab.id)
      return
    }
    const request = filled ? filled.request : tab.request
    if (!store().isRestricted && !(await mayRunCommand(request))) return
    if (!(await confirmProtected([request]))) return
    sendSequence += 1
    const pendingId = `${tab.id}-${sendSequence}`
    store().startTabRequest(tab.id, pendingId)
    store().patchTab(tab.id, { pastRequest: null })
    const { auth, response, tests, extraction, sent: outgoing } = await execute(request, pendingId)
    if (outgoing) lastSent.set(response, outgoing)
    const sent = withoutBodyComments(withoutFormGiven(request))
    store().finishTabRequest(tab.id, pendingId, response, { tests, extraction }, sent)
    if (auth.oauth2 !== tab.request.auth.oauth2) setToken(tab.id, auth.oauth2)
    if (!UNRECORDED_ERRORS.includes(response.error)) {
      const at = new Date().toISOString()
      const responseId = await keptResponses.keep(response, sent)
      if (responseId) store().markKeptResponse(tab.id, response, responseId)
      store().addToHistory(sent, historyCallOf(response, at, { responseId }), historyLimits())
    }
  }

  const saveSettings = async (settings) => {
    await backend.network.saveSettings(settings)
    store().setSettings(withoutPassphrases(settings))
  }

  function openRunner(folderId) {
    const wasOpen = store().runner.isOpen
    store().openRunner(folderId)
    if (wasOpen) showWindow(MODELESS_WINDOWS.runner.id)
  }

  function closeRunner() {
    runner.stop()
    store().closeRunner()
  }

  async function saveTab(tabId) {
    const saved = await backend.saveRequest(normalizeRequest(tabById(tabId).request))
    store().upsertRequest(saved)
    store().updateTabRequest(tabId, { id: saved.id })
    store().patchTab(tabId, { pastRequest: null })
    store().showNotice(TEXT.saved(saved.name))
  }

  const saveRequestTab = attempt(TEXT.saveFailed, () => saveTab(activeTab().id))

  function save() {
    const tab = activeTab()
    if (isFlowTab(tab)) return flows.save(tab.id)
    if (isSpecTab(tab)) return specs.save(tab.id)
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
    if (request) await keepRequest(request)
    await backend.deleteRequests([id])
    store().removeRequest(id)
  })

  const removeFolder = attempt(TEXT.deleteFolderFailed, async (folder) => {
    await keepFolder(folder)
    const moved = store().requests
      .filter((request) => request.folderId === folder.id)
      .map((request) => ({ ...request, folderId: folder.parentId || '' }))
    if (moved.length > 0) await backend.saveRequests(moved)
    store().deleteFolder(folder.id)
  })

  const generateCode = attempt(TEXT.codeFailed, async () => {
    if (isGrpcRequest(activeTab().request)) throw new Error(TEXT.noGrpcCode)
    if (isMcpRequest(activeTab().request)) throw new Error(TEXT.noMcpCode)
    const prepared = await backend.prepare(withInheritance(store(), activeTab().request), activeVariables())
    const { generateAllSnippets } = await import('./codegen/codeGenerator')
    const sent = lastSent.get(activeTab().response)
    const preparedSent = sent && await backend.prepare(withInheritance(store(), sent.request), sent.variables).catch(() => null)
    const differs = preparedSent && JSON.stringify(preparedSent) !== JSON.stringify(prepared)
    store().openCodeDialog(generateAllSnippets(prepared), differs ? generateAllSnippets(preparedSent) : null)
  })

  const fillFromCurl = (tabId, parsed) => {
    const tab = tabById(tabId)
    if (!tab) return
    const { id, name, folderId, extractors, examples: kept } = tab.request
    store().updateTabRequest(tabId, { ...parsed, id, name, folderId, extractors, examples: kept })
  }

  const askAboutCurlFiles = (tabId, parsed, paths) => store().showConfirm(
    CURL_FILES_TEXT.title,
    [CURL_FILES_TEXT.message, ...fileReadsParts(paths)],
    () => fillFromCurl(tabId, parsed),
    null,
    'outline',
    CURL_FILES_TEXT.withThem,
    { text: CURL_FILES_TEXT.withoutThem, run: () => fillFromCurl(tabId, withoutActiveContent(parsed)) },
  )

  const pasteCurl = attempt(TEXT.curlFailed, async (text) => {
    const tabId = activeTab().id
    const [command, ...others] = curlCommands(text)
    const parsed = normalizeRequest(await backend.parseCurl(command ?? text))
    const paths = filePathsIn([parsed])
    if (paths.length > 0) askAboutCurlFiles(tabId, parsed, paths)
    else fillFromCurl(tabId, parsed)
    if (others.length > 0) store().showNotice(TEXT.curlMore(others.length), null, { label: TEXT.curlImportAll, run: () => store().openImportDialog() })
  })

  const scopedNote = (data) => {
    const names = scopedFolderNames(data)
    return [
      ...(names.environments.length > 0 ? [IMPORT_RESULT_TEXT.scopedEnvironments(names.environments)] : []),
      ...(names.variables.length > 0 ? [IMPORT_RESULT_TEXT.scopedVariables(names.variables)] : []),
    ]
  }

  const addImported = attempt(TEXT.importFailed, async (imported) => {
    await tree.shareOrder()
    const workspacePath = store().workspaceStatus.path
    const data = scopedImport(placedAfterRoot(store(), withImportedSettings(imported, workspacePath)), workspacePath)
    const { requests, folders } = data
    if (requests.length > 0) await addingRequests(requests.length, async () => store().upsertRequests(await backend.saveRequests(requests)))
    store().mergeFolders(folders)
    if (data.flows?.length > 0) await flows.addImported(data.flows)
    store().adoptCollectionSettings(data.settings)
    const environments = store().mergeEnvironments(data.environments)
    const globals = store().mergeEnvironments(data.globals, SCOPE_GLOBAL)
    const skippedEnvironments = environments.skipped
    const skippedGlobals = globals.skipped
    const variablesMerged = store().mergeCollectionVariables(data.variables, data.variablesMeta)
    const warnings = [
      ...(variablesMerged ? [] : [TEXT.skippedCollectionVariables]),
      ...[...skippedEnvironments, ...skippedGlobals].map(TEXT.skippedEnvironment),
      ...[...environments.joined, ...globals.joined].map(IMPORT_RESULT_TEXT.joinedEnvironment),
      ...warningsIn(data.remarks),
    ]
    const counts = countImported(data)
    const merged = {
      ...counts,
      environments: counts.environments - skippedEnvironments.length,
      globals: counts.globals - skippedGlobals.length,
      variables: variablesMerged ? counts.variables : ownedVariableCount(data.folders),
    }
    const summary = TEXT.imported(describeCounts(merged))
    const notes = [...scopedNote(data), ...notesIn(data.remarks), ...warnings]
    const first = requests[0]
    if (notes.length === 0 && first) {
      store().showNotice(summary, null, { label: TEXT.openFirstRequest, run: () => store().openRequestTab(first) })
      return
    }
    store().showAlert(TEXT.importComplete, [summary, ...notes].join('\n'), DIALOG_TEXT.ok, warnings.length > 0 ? 'warning' : 'success')
  })

  const leavingOutActive = (data, kinds, withoutActiveRequests) => ({
    ...withoutActiveRequests(data),
    remarks: [remark(ACTIVE_IMPORT_TEXT.leftOut(kinds)), ...withoutRemarksOn(data.remarks, kinds)],
  })

  const askAboutActive = (data, { activeKindsOf, countActiveRequests, fileReadPathsOf, withoutActiveRequests }) => new Promise((resolve) => {
    const kinds = activeKindsOf(data)
    const proceed = (chosen) => async () => {
      await addImported(chosen)
      resolve(true)
    }
    store().showConfirm(
      ACTIVE_IMPORT_TEXT.title(kinds),
      [ACTIVE_IMPORT_TEXT.message(countActiveRequests(data), kinds), ...fileReadsParts(fileReadPathsOf(data))],
      proceed(data),
      () => resolve(false),
      'outline',
      ACTIVE_IMPORT_TEXT.withThem(kinds),
      { text: ACTIVE_IMPORT_TEXT.withoutThem(kinds), run: proceed(leavingOutActive(data, kinds, withoutActiveRequests)) },
    )
  })

  const addReviewed = async (data) => {
    const importExport = await loadImportExport()
    const active = await reportingProgress(IMPORT_TEXT.checkingRequests, (report) => importExport.countActiveRequestsInSlices(data, report))
    if (active > 0) return askAboutActive(data, importExport)
    await addImported(data)
    return true
  }

  const importData = attempt(TEXT.importFailed, async (imported) => {
    const { sanitizeImportInSlices } = await loadImportExport()
    const existing = { requestIds: idsOf(store().requests), folderIds: idsOf(store().folders), flows: store().flows }
    return addReviewed(await reportingProgress(IMPORT_TEXT.readingRequests, (report) => sanitizeImportInSlices(imported, existing, report)))
  })

  const importShared = async (imported) => {
    const { keepingOwnVariables } = await import('./data/shareContent')
    return importData(keepingOwnVariables(imported, store().environments, store().folders))
  }

  const openapi = createSpecActions({ backend, attempt, addImported: addReviewed })
  const specs = createSpecEditorActions(backend, { attempt, promptForName, openapi, mock })

  const importer = createImporterClient(backend)

  const download = attempt(TEXT.saveFileFailed, async () => {
    const { response } = activeTab()
    await backend.saveFile(downloadName(response), bodyBase64(response), mimeType(response))
  })

  const saveSentBody = attempt(TEXT.saveFileFailed, (sent) => backend.saveFile(sentFileName(sent), bodyBase64(sent), mimeType(sent)))

  const saveBase64File = attempt(TEXT.saveFileFailed, (name, base64, mime) => backend.saveFile(name, base64, mime))

  const saveTextFile = attempt(TEXT.saveFileFailed, (name, text, mime) => (
    backend.saveFile(name, textToBase64(text), mime)
  ))

  const exportCalls = (rows) => {
    const resolved = selectResolvedVariables(store())
    return saveTextFile(CALLS_FILE_NAME, callsCsv(rows, csvHeaders(), (entry) => shownUrl(entry.url, resolved, entry.auth)), CSV_MEDIA_TYPE)
  }

  const runCoverage = (results) => coverageOfRun(backend, results)

  const downloadRunReport = async (format = 'html') => {
    const run = runner.describeRun()
    if (!run) return undefined
    const { runner: state } = store()
    const environmentOf = (folderId) => environmentForFolder(store(), folderId)?.name
    const usedBy = (result) => store().environments.find((environment) => environment.id === result.environmentId)?.name
    const environment = environmentsUsed(state.results, usedBy) || environmentOf(state.folderId) || ''
    const coverage = await runCoverage(state.results)
    const { file, type, build } = REPORT_FORMATS[format]
    return saveTextFile(file, await build(state.results, run, environment, null, coverage), type)
  }

  const deleteAllData = attempt(DATA_TEXT.failed, async () => {
    store().suspendPersistence()
    await ai.forgetEverything()
    await backend.reset()
    forgetLastResponses()
    useAppStore.persist.clearStorage()
    markDataDeleted()
    window.location.reload()
  })

  const confirmDeleteAllData = () => store().showDeleteData(deleteAllData)

  const openExport = () => {
    store().closePreferencesDialog()
    store().openImportDialog(EXPORT_TAB)
  }

  function createFolder(parentId = '') {
    const title = parentId ? TEXT.newSubfolder : TEXT.newFolder
    promptForName(title, TEXT.folderName, '', (name) => store().addFolder(name, parentId), DIALOG_TEXT.create)
  }

  function renameFolder(folder) {
    promptForName(TEXT.renameFolder, TEXT.folderName, folder.name, (name) => store().renameFolder(folder.id, name))
  }

  const setRequestTags = attempt(TEXT.tagsFailed, (request, tags) => updateSavedRequest(request, { tags }))

  function renameRequest(request) {
    const rename = attempt(TEXT.renameRequestFailed, (name) => updateSavedRequest(request, { name }))
    promptForName(TEXT.renameRequest, TEXT.requestName, request.name, rename)
  }

  function deleteRequest(request) {
    store().showConfirm(
      TEXT.deleteRequest,
      joinedNotes(TEXT.deleteRequestMessage(request.name), linkNote([request.id])),
      () => removeRequest(request.id),
      null,
      DESTRUCTIVE,
    )
  }

  function deleteFolder(folder) {
    store().showConfirm(
      TEXT.deleteFolder,
      folderDeletionMessage(folder),
      () => removeFolder(folder),
      null,
      DESTRUCTIVE,
    )
  }

  const removeItems = attempt(TREE_TEXT.deleteManyFailed, async (entries) => {
    const requestIds = entries.filter((entry) => entry.kind === ROW_REQUEST).map((entry) => entry.id)
    if (requestIds.length > 0) {
      await Promise.all(store().requests.filter((request) => requestIds.includes(request.id)).map(keepRequest))
      await backend.deleteRequests(requestIds)
      store().removeRequests(requestIds)
    }
    const parentOf = new Map(store().folders.map((folder) => [folder.id, folder.parentId || '']))
    const chosen = new Set(entries.filter((entry) => entry.kind === ROW_FOLDER).map((entry) => entry.id))
    const deepestFirst = [...chosen].sort((first, second) => folderDepth(second, parentOf) - folderDepth(first, parentOf))
    for (const id of deepestFirst) {
      const folder = store().folders.find((candidate) => candidate.id === id)
      if (folder) await removeFolder(folder)
    }
  })

  function deleteItems(entries, onDone) {
    const { requests, folders } = countKinds(entries)
    const requestIds = entries.filter((entry) => entry.kind === ROW_REQUEST).map((entry) => entry.id)
    store().showConfirm(
      TREE_TEXT.deleteManyTitle,
      joinedNotes(TREE_TEXT.deleteManyMessage(requests, folders), linkNote(requestIds)),
      async () => {
        await removeItems(entries)
        onDone?.()
      },
      null,
      DESTRUCTIVE,
    )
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

  function closeTab(tabId) {
    const { tabs, requests } = store()
    const tab = tabs.find((candidate) => candidate.id === tabId)
    if (!tab) return
    const close = () => {
      cancelTab(tab)
      store().closeTab(tabId)
    }
    if (isFlowTab(tab)) {
      if (getPreferences().confirmCloseTab) flows.close(tabId, close)
      else {
        flows.discard(tabId)
        close()
      }
      return
    }
    if (isSpecTab(tab)) {
      if (getPreferences().confirmCloseTab) specs.close(tabId, close)
      else close()
      return
    }
    const saved = requests.find((request) => request.id === tab.request.id)
    if (!getPreferences().confirmCloseTab || !isRequestDirty(requestAfterPast(tab), saved)) {
      close()
      return
    }
    const saveAndClose = attempt(TEXT.saveFailed, async () => {
      leavePastRequest(tabId)
      await saveTab(tabId)
      close()
    })
    store().showConfirm(
      TEXT.closeTab,
      TEXT.closeTabMessage(tab.request.name),
      close,
      null,
      DESTRUCTIVE,
      TEXT.dontSave,
      { text: DIALOG_TEXT.save, run: saveAndClose },
    )
  }

  const ai = createAiActions(backend, { importData, openapi })
  ai.load()
  const trash = createTrashActions(backend)
  trash.purgeExpired()
  const storageActions = createStorageActions(backend, attempt)
  const tree = createTreeActions(backend, attempt)
  const tabActions = createTabActions(backend, attempt, cancelTab, flows, specs)

  const activeSavedSource = () => {
    const { id } = activeTab().request
    return id && store().requests.some((request) => request.id === id) ? { kind: ROW_REQUEST, id } : null
  }

  const sendSample = () => {
    store().openRequestTab(normalizeRequest(SAMPLE_REQUEST))
    return send()
  }

  const savedRequestOf = (entry) => {
    const saved = entry.requestId && store().requests.find((request) => request.id === entry.requestId)
    return saved && historyIdentityOf(normalizeRequest(saved)) === historyIdentityOf(entry) ? saved : null
  }

  const openHistoryEntry = ({ statusCode, noResponse, calls, requestId, ...entry }, call = null) => {
    const saved = savedRequestOf({ ...entry, requestId })
    if (saved) store().openRequestTab(saved)
    else store().openRequestTab({ ...entry, id: '', timestamp: '' }, { historyId: entry.id })
    store().patchTab(store().activeTabId, { keptChoice: call?.responseId ? { key: call.responseId } : null })
  }

  const openHistoryCalls = (entry) => {
    openHistoryEntry(entry)
    store().showResponseTab(store().activeTabId, TAB_CALLS)
  }

  let removal = { noticeId: '', items: [] }

  const pendingRemovals = () => (store().notice?.id === removal.noticeId ? removal.items : [])

  const keptResponses = createKeptResponses(backend, () => keptResponseIds(pendingRemovals().map(({ entry }) => entry)))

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

  function saveLatestRequest() {
    const [latest] = store().requestHistory
    if (!activeTab().request.url && latest) openHistoryEntry(latest)
    return save()
  }

  function openTests() {
    const { requests } = store()
    const isSaved = requests.some((request) => request.id === activeTab().request.id)
    if (!isSaved && requests.length > 0) store().openRequestTab(requests[requests.length - 1])
    store().setRequestPanel(TESTS_PANEL)
  }

  const onboardingSteps = {
    [STEP_SEND]: sendSample,
    [STEP_SAVE]: saveLatestRequest,
    [STEP_VARIABLE]: () => store().defineVariable(EXAMPLE_VARIABLE_NAME),
    [STEP_CHECK]: openTests,
    [STEP_RUN]: () => openRunner(),
    [STEP_EXPLORE]: () => {
      store().completeOnboardingStep(STEP_EXPLORE)
      store().openExplore()
    },
  }

  const openNewRequest = (folderId = '') => {
    const waiting = store().tabs.find((tab) => !tab.response && (tab.request.folderId || '') === folderId && isUntouchedRequest(tab.request))
    if (waiting) store().setActiveTab(waiting.id)
    else store().newTab(folderId)
    focusAddressSoon()
  }

  const commands = {
    newRequest: () => openNewRequest(),
    saveRequest: save,
    sendRequest: send,
    generateCode,
    duplicateRequest: () => duplicateRequest(activeTab().request),
    closeTab: () => closeTab(store().activeTabId),
    openRequest: (request) => store().openRequestTab(request),
    closeOtherTabs: () => tabActions.closeOthers(store().activeTabId),
    closeSavedTabs: tabActions.closeSaved,
    keepTab: tabActions.pinActive,
    copyRequest: () => {
      const source = activeSavedSource()
      if (source) tree.copyItem(source)
    },
    pasteRequest: () => tree.pasteItem(activeSavedSource()),
    openHistory: openHistoryEntry,
    reopenTab: () => store().reopenClosedTab(),
    toggleSidebar: () => store().toggleSidebar(),
    shortcuts: () => store().openShortcutsDialog(),
    findRequest: () => store().openCommandPalette('requests'),
    globalSearch: () => store().openGlobalSearch(),
    dependencyGraph: () => store().openDependencyGraph(),
    newFolder: () => createFolder(),
    newSpec: () => specs.create(),
    collapseFolders: () => store().collapseFolders(),
    clearHistory,
    showWelcome: () => store().showWelcome(),
    switchInterface: () => updatePreferences({ interfaceMode: otherInterface(getPreferences().interfaceMode) }),
    about: () => store().openAbout(),
    installApp: promptInstall,
    switchEnvironment: (environmentId) => store().setActiveEnvironment(environmentId),
    workspaceSwitcher: () => storageActions?.openSwitcher(),
    openFolder: () => storageActions?.openFolder(),
    switchWorkspace: (path) => storageActions?.reopen(path),
    export: openExport,
    share: () => store().openImportDialog(SHARE_TAB),
    collectionSettings: () => store().openFolderSettings(collectionSettingsTarget(store(), activeTab().request.folderId)),
    allCollectionsSettings: () => store().openFolderSettings(),
    preferences: () => store().openPreferencesDialog(),
    lintSpec: openapi.lintLatest,
    diffSpecs: () => openapi.openDiff(),
    reset: confirmDeleteAllData,
    aiRequest: () => ai.start(TASK_REQUEST),
    aiTests: () => ai.start(TASK_TESTS),
    aiScript: () => ai.start(TASK_SCRIPT),
    aiExplain: () => ai.start(TASK_EXPLAIN),
    aiDocs: () => ai.start(TASK_DOCS),
    aiSearch: () => ai.start(TASK_SEARCH),
    aiSchema: () => ai.start(TASK_SCHEMA),
    recentlyDeleted: trash.open,
    aiMock: () => ai.start(TASK_MOCK),
    aiSettings: ai.openSettings,
    sendSample,
    commandPalette: () => store().openCommandPalette(),
    openFeature: (id) => features.open(id),
    explore: () => store().openExplore(),
    whatsNew: () => store().openWhatsNew(),
  }

  const features = createFeatureActions({
    backend,
    commands,
    monitors,
    mock,
    capture,
    agents,
    loadTest,
    negative,
    examples,
    flows,
    openRunner,
    hasStorage: Boolean(storageActions),
    openExport,
    saveRequests: (requests) => backend.saveRequests(requests),
  })

  return {
    ai,
    features,
    flows,
    specs,
    send,
    sockets,
    grpcStreams,
    examples,
    mock,
    capture,
    agents,
    loadTest,
    monitors,
    secrets: backend.secrets,
    processEnv: createProcessEnvActions(backend),
    trash,
    storage: storageActions && {
      ...storageActions,
      confirmTrustAndSend: () => storageActions.confirmTrustThen(send),
      git: { ...storageActions.git, suggestMessage: async () => ai.start(TASK_COMMIT, { diff: await storageActions.git.stagedDiffText() }) },
    },
    backups: createBackupActions(backend),
    runExtractors,
    getToken,
    forgetToken,
    discoverEndpoints,
    cancelToken: () => cancelSignIn(backend),
    oauthCallback: backend.oauthCallback,
    canConfigureNetwork: Boolean(backend.network),
    testProxy: (proxy, target) => backend.testProxy(proxy, target, activeVariables()),
    saveSettings,
    pickFile: (title) => backend.network.pickFile(title),
    collectionNetwork: () => backend.network.collection(),
    saveCollectionPassphrase: (host, certFile, passphrase) => backend.network.saveCollectionPassphrase(host, certFile, passphrase),
    openRunner,
    openDependencyGraph: (folderId) => store().openDependencyGraph(folderId),
    negative,
    openFolderSettings: (folderId) => store().openFolderSettings(folderId),
    closeRunner,
    startRun: async (options) => {
      if (await confirmProtected(requestsToRun(store(), options.folderId, options.tagFilter ?? NO_TAG_FILTER))) await runner.start(options)
    },
    stopRun: runner.stop,
    downloadRunReport,
    scheduleRun: (folderId, data) => {
      store().closeRunner()
      monitors.open({ kind: 'folder', id: folderId, data })
    },
    runCoverage,
    loadSchema,
    loadGrpcSchema,
    loadMcpCatalog,
    acceptMcpTools,
    signInToMcpServer,
    closeMcpSignIn,
    setGrpcProtos,
    save,
    generateCode,
    pasteCurl,
    importData,
    importShared,
    openapi,
    importer,
    scan: createScanClient(backend),
    goToRequest: (requestId) => {
      const request = store().requests.find((candidate) => candidate.id === requestId)
      if (request) store().openRequestTab(request)
    },
    shareFolder: (folderId) => store().openImportDialog(SHARE_TAB, folderId),
    shareRequest: (requestId) => store().openImportDialog(SHARE_TAB, requestId),
    shareLinkBase: clientUrl(backend.webAppUrl),
    download,
    saveSentBody,
    saveTextFile,
    exportCalls,
    exportHistoryHar: (history) => saveTextFile(HAR_FILE_NAME, JSON.stringify(historyToHar(history, __APP_VERSION__), null, 2), HAR_MEDIA_TYPE),
    saveBase64File,
    createFolder,
    renameFolder,
    deleteFolder,
    renameRequest,
    setRequestTags,
    duplicateRequest,
    moveRequest: (request, folderId) => tree.moveToFolder({ kind: ROW_REQUEST, id: request.id }, folderId),
    deleteRequest,
    deleteItems,
    clearHistory,
    closeTab,
    tree,
    tabs: tabActions,
    cancel: () => cancelTab(activeTab()),
    openImport: () => store().openImportDialog(),
    beginOnboardingStep: (id) => onboardingSteps[id](),
    runCommand: (action, payload) => commands[action]?.(payload),
    newRequest: openNewRequest,
    openRequest: (request) => store().openRequestTab(request),
    previewRequest: (request) => store().openRequestTab(request, { preview: true }),
    openHistoryEntry,
    openHistoryCalls,
    removeHistoryEntry,
    removeHistoryCall,
    undoHistoryRemoval,
    readKeptResponse: keptResponses.read,
    forgetKeptResponse: (responseId) => store().forgetKeptResponse(responseId),
    showPastRequest,
    leavePastRequest,
    openSentRequest: (request) => store().openRequestTab({ ...normalizeRequest(request), id: '', timestamp: '' }),
    startKeepingResponses: keptResponses.start,
  }
}
