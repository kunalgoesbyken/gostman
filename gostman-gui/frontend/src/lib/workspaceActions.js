import { createAiActions } from './ai/session'
import { TASK_COMMIT } from './ai/tasks'
import { createAgentActions } from './agents/agentsSession'
import { createCaptureActions } from './capture/captureSession'
import { createLoadTestActions } from './run/loadTestSession'
import { createNegativeActions } from './run/negativeSession'
import { createMonitorActions } from './monitors/monitorSession'
import { createExampleActions } from './request/exampleActions'
import { createImporterClient } from './data/importerClient'
import { createScanClient } from './data/scanClient'
import { createExecutor } from './run/execution'
import { createMockActions } from './mock/mockServer'
import { withoutPassphrases } from './auth/network'
import { ROW_REQUEST } from './tree/collectionTree'
import { normalizeRequest } from './request/request'
import { clientUrl } from './data/sharedLink'
import { createSocketActions } from './realtime/socketSessions'
import { createGrpcStreamActions } from './grpc/grpcSessions'
import { createSpecActions } from './specs/specActions'
import { createProcessEnvActions } from './variables/processEnvActions'
import { createStorageActions } from './storage/storageActions'
import { createOtherTabsActions } from './storage/otherTabs'
import { createBackupActions } from './storage/backupActions'
import { createTabActions } from './tabs/tabActions'
import { createTreeActions } from './tree/treeActions'
import { createFlowActions } from './flows/flowActions'
import { createSpecEditorActions } from './specs/specEditorActions'
import { createFeatureActions } from './features/featureActions'
import { createTrashActions } from './tree/trashSession'
import { createActionContext } from './actions/context'
import { createOAuthActions } from './actions/oauthActions'
import { createProtocolActions } from './actions/protocolActions'
import { createSendActions } from './actions/sendActions'
import { createRequestActions } from './actions/requestActions'
import { createSaveActions } from './actions/saveActions'
import { createFolderActions } from './actions/folderActions'
import { createImportActions } from './actions/importActions'
import { createFileActions } from './actions/fileActions'
import { createRunActions } from './actions/runActions'
import { createHistoryActions } from './actions/historyActions'
import { createCommandActions } from './actions/commandActions'
import { EXPORT_TAB, SHARE_TAB } from './data/transferTabs'

export function createWorkspaceActions(backend, appStore) {
  const ctx = createActionContext(backend, appStore)
  const { store, attempt, promptForName, cancelTab } = ctx
  const hasDesktopEngine = Boolean(backend.network)

  ctx.oauth = createOAuthActions(ctx)
  ctx.protocols = createProtocolActions(ctx)
  ctx.sending = createSendActions(ctx)
  ctx.requests = createRequestActions(ctx)
  ctx.saves = createSaveActions(ctx)
  ctx.folders = createFolderActions(ctx)
  ctx.imports = createImportActions(ctx)
  ctx.files = createFileActions(ctx)

  ctx.sockets = createSocketActions(backend)
  const grpcStreams = createGrpcStreamActions(backend)
  ctx.execute = createExecutor(backend, { state: store })
  ctx.running = createRunActions(ctx)
  const examples = createExampleActions(backend, attempt)
  const mock = createMockActions(backend)
  const capture = createCaptureActions(backend, mock)
  const agents = createAgentActions(backend, { readKept: (id) => ctx.history.keptResponses.read(id) })
  const loadTest = createLoadTestActions(backend)
  const negative = createNegativeActions(ctx.running.runNegative)
  ctx.monitors = createMonitorActions(backend, { execute: createExecutor(backend, { state: store, boundWaits: true }) })
  ctx.onStart(ctx.monitors.start)
  ctx.onStart(ctx.sockets.watch)
  ctx.onStart(capture.watch)
  ctx.onStart(grpcStreams.watch)
  ctx.onStart(mock.watchWhileUsed)
  ctx.onStart(agents.watchWhileOpen)
  ctx.flows = createFlowActions(backend, { attempt, execute: ctx.execute, promptForName })
  ctx.onStart(ctx.flows.watch)
  ctx.onStart(loadTest.watch)
  ctx.onStart(negative.watch)

  ctx.openapi = createSpecActions({ backend, attempt, addImported: ctx.imports.addReviewed, amendHistory: (step) => ctx.tree.amendLatest(step) })
  ctx.specs = createSpecEditorActions(backend, { attempt, promptForName, openapi: ctx.openapi, mock })

  const importer = createImporterClient(backend)

  ctx.ai = createAiActions(backend, { importData: ctx.imports.importData, openapi: ctx.openapi })
  ctx.ai.load()
  ctx.trash = createTrashActions(backend, { flows: ctx.flows, specs: ctx.specs })
  ctx.trash.purgeExpired()
  ctx.storageActions = createStorageActions(backend, attempt, ctx.saves.holding)
  if (ctx.storageActions) ctx.onStart(ctx.storageActions.watchLeaving)
  const otherTabs = createOtherTabsActions(backend, attempt, ctx.saves.holding)
  ctx.tree = createTreeActions(backend, attempt)
  ctx.tabActions = createTabActions(backend, attempt, cancelTab, ctx.flows, ctx.specs, ctx.saves)

  ctx.history = createHistoryActions(ctx)
  ctx.keptResponses = ctx.history.keptResponses

  const { commands, onboardingSteps, openExport } = createCommandActions(ctx)

  ctx.features = createFeatureActions({
    backend,
    commands,
    monitors: ctx.monitors,
    mock,
    capture,
    agents,
    loadTest,
    negative,
    examples,
    flows: ctx.flows,
    openRunner: ctx.running.openRunner,
    hasStorage: Boolean(ctx.storageActions),
    openExport,
    saveRequests: (requests) => backend.saveRequests(requests),
  })

  const { storageActions } = ctx
  const { oauth, protocols, sending, requests, folders, imports, files, running, history } = ctx

  return {
    start: ctx.start,
    ai: ctx.ai,
    features: ctx.features,
    flows: ctx.flows,
    specs: ctx.specs,
    send: sending.send,
    sockets: ctx.sockets,
    grpcStreams,
    examples,
    mock,
    capture,
    agents,
    loadTest,
    monitors: ctx.monitors,
    secrets: backend.secrets,
    processEnv: createProcessEnvActions(backend),
    trash: ctx.trash,
    storage: storageActions && {
      ...storageActions,
      confirmTrustAndSend: () => storageActions.confirmTrustThen(sending.send),
      git: { ...storageActions.git, suggestMessage: async () => ctx.ai.start(TASK_COMMIT, { diff: await storageActions.git.stagedDiffText() }) },
    },
    backups: createBackupActions(backend),
    otherTabs,
    runExtractors: sending.runExtractors,
    getToken: oauth.getToken,
    forgetToken: oauth.forgetToken,
    discoverEndpoints: oauth.discoverEndpoints,
    cancelToken: oauth.cancelToken,
    oauthCallback: backend.oauthCallback,
    canConfigureNetwork: hasDesktopEngine,
    canSendRawSockets: hasDesktopEngine,
    testProxy: (proxy, target) => backend.testProxy(proxy, target, ctx.activeVariables()),
    saveSettings: async (settings) => {
      await backend.network.saveSettings(settings)
      store().setSettings(withoutPassphrases(settings))
    },
    pickFile: (title) => backend.network.pickFile(title),
    collectionNetwork: () => backend.network.collection(),
    saveCollectionPassphrase: (host, certFile, passphrase) => backend.network.saveCollectionPassphrase(host, certFile, passphrase),
    openRunner: running.openRunner,
    openDependencyGraph: (folderId) => store().openDependencyGraph(folderId),
    negative,
    openFolderSettings: (folderId) => store().openFolderSettings(folderId),
    closeRunner: running.closeRunner,
    startRun: running.startRun,
    stopRun: running.stopRun,
    downloadRunReport: running.downloadRunReport,
    scheduleRun: running.scheduleRun,
    runCoverage: running.runCoverage,
    chooseProtocol: protocols.chooseProtocol,
    loadSchema: protocols.loadSchema,
    loadGrpcSchema: protocols.loadGrpcSchema,
    loadMcpCatalog: protocols.loadMcpCatalog,
    acceptMcpTools: protocols.acceptMcpTools,
    signInToMcpServer: protocols.signInToMcpServer,
    closeMcpSignIn: protocols.closeMcpSignIn,
    setGrpcProtos: protocols.setGrpcProtos,
    save: requests.save,
    saveAll: ctx.saves.saveAll,
    generateCode: sending.generateCode,
    pasteCurl: requests.pasteCurl,
    importData: imports.importData,
    importShared: imports.importShared,
    openapi: ctx.openapi,
    importer,
    scan: createScanClient(backend),
    goToRequest: (requestId) => {
      const request = store().requests.find((candidate) => candidate.id === requestId)
      if (request) store().openRequestTab(request)
    },
    exportFolder: (folderId) => store().openImportDialog(EXPORT_TAB, folderId),
    shareFolder: (folderId) => store().openImportDialog(SHARE_TAB, folderId),
    shareRequest: (requestId) => store().openImportDialog(SHARE_TAB, requestId),
    shareLinkBase: clientUrl(backend.webAppUrl),
    download: files.download,
    saveSentBody: files.saveSentBody,
    saveTextFile: files.saveTextFile,
    exportCalls: files.exportCalls,
    exportHistoryHar: files.exportHistoryHar,
    saveBase64File: files.saveBase64File,
    createFolder: folders.createFolder,
    renameFolder: folders.renameFolder,
    deleteFolder: folders.deleteFolder,
    renameRequest: requests.renameRequest,
    setRequestTags: requests.setRequestTags,
    duplicateRequest: requests.duplicateRequest,
    moveRequest: (request, folderId) => ctx.tree.moveToFolder({ kind: ROW_REQUEST, id: request.id }, folderId),
    deleteRequest: requests.deleteRequest,
    deleteItems: folders.deleteItems,
    clearHistory: history.clearHistory,
    closeTab: requests.closeTab,
    tree: ctx.tree,
    tabs: ctx.tabActions,
    cancel: sending.cancel,
    openImport: () => store().openImportDialog(),
    beginOnboardingStep: (id) => onboardingSteps[id](),
    runCommand: (action, payload) => commands[action]?.(payload),
    newRequest: requests.openNewRequest,
    openRequest: (request) => store().openRequestTab(request),
    previewRequest: (request) => store().openRequestTab(request, { preview: true }),
    openHistoryEntry: history.openHistoryEntry,
    openHistoryCalls: history.openHistoryCalls,
    removeHistoryEntry: history.removeHistoryEntry,
    removeHistoryCall: history.removeHistoryCall,
    undoHistoryRemoval: history.undoHistoryRemoval,
    readKeptResponse: history.keptResponses.read,
    forgetKeptResponse: history.forgetKeptResponse,
    showPastRequest: history.showPastRequest,
    leavePastRequest: history.leavePastRequest,
    openSentRequest: (request) => store().openRequestTab({ ...normalizeRequest(request), id: '', timestamp: '' }),
    startKeepingResponses: history.keptResponses.start,
  }
}
