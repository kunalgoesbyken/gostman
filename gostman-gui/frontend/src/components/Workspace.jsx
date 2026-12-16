import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore, Suspense } from "react"
import { AlertTriangle } from "lucide-react"
import { installFeatureAccess, releaseFeatureAccess } from "../lib/features/featureAccess"
import { installEditorCommands, releaseEditorCommands } from "../lib/request/editorCommands"
import { Sidebar } from "./sidebar/Sidebar"
import { RequestBar } from "./request/RequestBar"
import { DiskChangeNotice } from "./git/DiskChangeNotice"
import { LastChangeLine } from "./git/LastChangeLine"
import { TARGET_REQUEST } from "../lib/comments/commentsSession"
import { BesideResponse } from "./response/BesideResponse"
import { ResponsePanel } from "./response/ResponsePanel"
import { AppDialogs } from "./shell/AppDialogs"
import { ErrorBoundary, SCOPE_PANEL } from "./shell/ErrorBoundary"
import { AppHeader } from "./shell/AppHeader"
import { NoticeToast } from "./shell/NoticeToast"
import { ProtectedStrip } from "./variables/ProtectedStrip"
import { TourCard } from "./shell/TourCard"
import { StatusBar } from "./shell/StatusBar"
import { WindowEdges, useAdjustableWindow, useFramelessWindow } from "./shell/WindowResize"
import { TabBar } from "./tabs/TabBar"
import { RequestTabs } from "./request/RequestTabs"
import { VariablesView } from "./variables/VariablesView"
import { AppSkeleton } from "./shell/AppSkeleton"
import { Button } from "./ui/button"
import { DialogPending, DialogSuspense } from "./ui/dialog"
import { EmptyState } from "./ui/emptyState"
import { WelcomePanel } from "./shell/WelcomePanel"
import { GettingStartedButton, useOnboardingCompletion } from "./shell/GettingStarted"
import { isDocumentTab, isFlowTab, isSpecTab, resolvedVariablesFor, restoreTabDrafts, selectActiveVariables, selectIsDialogOpen, selectResolvedVariables, useActiveTab, useAppStore } from "../store/appStore"
import { useAutoSave } from "../hooks/useAutoSave"
import { useDocumentLanguage } from "../hooks/useDocumentLanguage"
import { useRequestFieldHandlers } from "../hooks/useRequestFieldHandlers"
import { useShortcuts } from "../hooks/useShortcuts"
import { useSharedSecretConnections } from "../hooks/useSecretConnections"
import { useAgentsStore } from "../lib/agents/agentsSession"
import { useCaptureStore } from "../lib/capture/captureSession"
import { chooseInterfaceForFirstRun } from "../lib/appearance/firstRunInterface"
import { useIsBasicInterface, usePreferences } from "../lib/appearance/preferences"
import { isLoadTestable, useLoadTestStore } from "../lib/run/loadTestSession"
import { useNegativeStore } from "../lib/run/negativeSession"
import { useMonitorStore } from "../lib/monitors/monitorSession"
import { useAiEnabled, useAiStore } from "../lib/ai/session"
import { TASK_EXPLAIN, TASK_REQUEST } from "../lib/ai/tasks"
import { isNarrowViewport } from "../lib/shell/layout"
import { isBlankRequest } from "../lib/request/requestChanges"
import { VIEW_FULL, VIEW_VARIABLES, viewOf } from "../lib/request/requestView"
import { VARS_PANEL } from "../lib/request/requestSections"
import { formValueEntry } from "../lib/variables/variablesForm"
import { forgetSharedLink, pendingSharedLink, subscribeToSharedLink } from "../lib/data/sharedLink"
import { currentOpenLink, dismissOpenLink, subscribeToOpenLink } from "../lib/data/openLink"
import { createOpenedPathHandler } from "../lib/storage/openedPathActions"
import { handleOpenedPaths } from "../lib/storage/openedPaths"
import { exportableVariables, foldersWithoutSecrets, listWithoutSecrets, withoutSecretValues } from "../lib/variables/variableScopes"
import { startSpecWatch } from "../lib/specs/specWatch"
import { createWorkspaceActions } from "../lib/workspaceActions"
import { requestCatalog, withReferenceNames } from "../lib/flows/catalog"
import { prefetchEditorWhenIdle } from "../lib/routePrefetch"
import { PANE_ADDRESS, PANE_SIDEBAR, cyclePane, focusAddress, focusPane, watchPaneFocus } from "../lib/shell/panes"
import { SIDEBAR_TEXT } from "../lib/tree/sidebarText"
import { DATA_TEXT } from "../lib/dataText"
import { APP_TEXT } from "../lib/appText"
import { WORKSPACE_TEXT } from "../lib/storage/workspaceText"
import { takeDataDeleted } from "../lib/storage/storage"
import { isSocketURL } from "../lib/realtime/socketUrl"
import { isSocketAddress, selectSession, useSocketStore } from "../lib/realtime/socketSessions"
import { messageOf } from "../lib/response/responseError"
import { lazyDialog, lazyNamed } from "../lib/shell/lazyNamed"

const CodeSnippetDialog = lazyDialog(() => import("./request/CodeSnippetDialog"), "CodeSnippetDialog")
const ImportExportDialog = lazyDialog(() => import("./data/ImportExportDialog"), "ImportExportDialog")
const IncomingShareDialog = lazyDialog(() => import("./data/IncomingShareDialog"), "IncomingShareDialog")
const ScanDialog = lazyDialog(() => import("./tools/ScanDialog"), "ScanDialog")
const NegativeDialog = lazyDialog(() => import("./tools/NegativeDialog"), "NegativeDialog")
const OpenLinkDialog = lazyDialog(() => import("./data/OpenLinkDialog"), "OpenLinkDialog")
const OpenFileDialog = lazyDialog(() => import("./data/OpenFileDialog"), "OpenFileDialog")
const CookiesDialog = lazyDialog(() => import("./auth/CookiesDialog"), "CookiesDialog")
const NetworkDialog = lazyDialog(() => import("./auth/NetworkDialog"), "NetworkDialog")
const ExamplesDialog = lazyDialog(() => import("./request/ExamplesDialog"), "ExamplesDialog")
const MockServerDialog = lazyDialog(() => import("./mock/MockServerDialog"), "MockServerDialog")
const AgentsDialog = lazyDialog(() => import("./agents/AgentsDialog"), "AgentsDialog")
const CaptureDialog = lazyDialog(() => import("./capture/CaptureDialog"), "CaptureDialog")
const MonitorsDialog = lazyDialog(() => import("./tools/MonitorsDialog"), "MonitorsDialog")
const LoadTestDialog = lazyDialog(() => import("./tools/LoadTestDialog"), "LoadTestDialog")
const SpecViewer = lazyDialog(() => import("./specs/SpecViewer"), "SpecViewer")
const SpecDiffDialog = lazyDialog(() => import("./specs/SpecDiffDialog"), "SpecDiffDialog")
const SpecSyncDialog = lazyDialog(() => import("./specs/SpecSyncDialog"), "SpecSyncDialog")
const FolderSettings = lazyDialog(() => import("./variables/FolderSettings"), "FolderSettings")
const DependencyGraphDialog = lazyDialog(() => import("./tools/DependencyGraphDialog"), "DependencyGraphDialog")
const RunnerDialog = lazyDialog(() => import("./tools/RunnerDialog"), "RunnerDialog")
const AiDialog = lazyDialog(() => import("./ai/AiDialog"), "AiDialog")
const FlowView = lazyNamed(() => import("./flows/FlowView"), "FlowView")
const SpecView = lazyNamed(() => import("./specs/SpecView"), "SpecView")
const loadCodeEditor = () => import("./request/CodeEditor")
const CodeEditor = lazyNamed(loadCodeEditor, "CodeEditor")

const DATA_SAVE_DELAY_MS = 400

const activeFirst = (environments, activeId) => [
  ...environments.filter((environment) => environment.id === activeId),
  ...environments.filter((environment) => environment.id !== activeId),
]
const CORNER_STACK = "pointer-events-none fixed inset-x-4 bottom-10 z-[60] flex flex-col gap-2 max-sm:contents sm:inset-x-auto sm:end-4 sm:items-end [&>*]:pointer-events-auto"

const store = () => useAppStore.getState()

function skipToMain() {
  const main = document.querySelector("main")
  focusAddress()
  if (!main.contains(document.activeElement)) main.focus()
}

function SidebarSlot(props) {
  const isSidebarOpen = useAppStore((s) => s.isSidebarOpen)
  if (!isSidebarOpen) return null
  return (
    <>
      <button
        type="button"
        tabIndex={-1}
        aria-label={SIDEBAR_TEXT.close}
        onClick={() => props.actions.runCommand("toggleSidebar")}
        className="absolute inset-0 z-20 bg-black/40 md:hidden"
      />
      <Sidebar {...props} />
    </>
  )
}

function focusSidebarSearch() {
  if (!store().isSidebarOpen) store().toggleSidebar()
  requestAnimationFrame(() => document.querySelector("aside input[type=search]")?.focus())
}

const hasFocusIn = (pane) => Boolean(document.activeElement?.closest(`[data-pane="${pane}"]`))

function returnFocusFromClosedSidebar() {
  return useAppStore.subscribe((state, previous) => {
    const isClosing = previous.isSidebarOpen && !state.isSidebarOpen
    if (isClosing && !isNarrowViewport() && hasFocusIn(PANE_SIDEBAR)) focusPane(PANE_ADDRESS)
  })
}

const aiShortcutHandlers = (actions) => ({
  aiGenerate: () => actions.ai.start(TASK_REQUEST),
  aiExplain: () => actions.ai.start(TASK_EXPLAIN),
})

const createShortcutHandlers = (actions, isAiOn) => {
  const handlers = {
    commandPalette: () => store().openCommandPalette(),
    findRequest: () => store().openCommandPalette("requests"),
    shortcutsHelp: () => store().openShortcutsDialog(),
    openPreferences: () => store().openPreferencesDialog(),
    newRequest: () => actions.newRequest(),
    saveRequest: actions.save,
    sendRequest: actions.send,
    closeTab: () => actions.closeTab(store().activeTabId),
    reopenTab: () => store().reopenClosedTab(),
    closeOtherTabs: () => actions.tabs.closeOthers(store().activeTabId),
    closeSavedTabs: () => actions.tabs.closeSaved(),
    keepTab: () => actions.tabs.pinActive(),
    nextTab: () => store().cycleTab(1),
    previousTab: () => store().cycleTab(-1),
    toggleSidebar: () => store().toggleSidebar(),
    focusSidebarSearch,
    nextPane: () => cyclePane(1),
    previousPane: () => cyclePane(-1),
    focusAddress,
    ...(isAiOn && aiShortcutHandlers(actions)),
  }
  if (actions.storage) {
    handlers.workspaceSwitcher = actions.storage.openSwitcher
    handlers.nextWorkspace = () => actions.storage.cycle(1)
    handlers.previousWorkspace = () => actions.storage.cycle(-1)
  }
  for (let position = 1; position <= 9; position += 1) handlers[`tab${position}`] = () => store().activateTabAt(position)
  return handlers
}

const isSocketOnly = (tab) => isSocketURL(tab.request.url) && !tab.response

function LoadFailure({ reason, onRetry }) {
  return (
    <div className="h-dvh overflow-y-auto bg-background">
      <EmptyState
        icon={AlertTriangle}
        title={APP_TEXT.loadFailure.title}
        description={APP_TEXT.loadFailure.description(reason)}
        action={<Button onClick={onRetry}>{APP_TEXT.loadFailure.retry}</Button>}
      />
    </div>
  )
}

function useStoredData(backend) {
  const isHydrated = useAppStore((s) => s.hydrated)
  const hydrate = useAppStore((s) => s.hydrate)
  const showAlert = useAppStore((s) => s.showAlert)
  const showNotice = useAppStore((s) => s.showNotice)
  const [failure, setFailure] = useState(null)

  useEffect(() => {
    if (isHydrated || failure) return undefined
    let isCurrent = true
    const adopt = (data) => {
      if (!isCurrent) return
      hydrate(data)
      if (data.notice) showAlert(APP_TEXT.loadFailure.unreadable, data.notice, APP_TEXT.loadFailure.ok, "warning")
      if (data.restricted) showNotice(WORKSPACE_TEXT.restrictedOpened)
      if (takeDataDeleted()) showNotice(DATA_TEXT.deleted)
    }
    const fail = (error) => {
      if (isCurrent) setFailure(messageOf(error))
    }
    Promise.all([backend.load(), restoreTabDrafts(backend.tabDrafts)]).then(([data]) => adopt(data)).catch(fail)
    return () => {
      isCurrent = false
    }
  }, [backend, isHydrated, failure, hydrate, showAlert, showNotice])

  const retry = useCallback(() => setFailure(null), [])

  return { isHydrated, failure, retry }
}

function usePersistence(backend) {
  const folders = useAppStore((s) => s.folders)
  const requestHistory = useAppStore((s) => s.requestHistory)
  const cookies = useAppStore((s) => s.cookies)
  const environments = useAppStore((s) => s.environments)
  const activeEnvironmentId = useAppStore((s) => s.activeEnvironmentId)
  const globalEnvironments = useAppStore((s) => s.globalEnvironments)
  const activeGlobalEnvironmentId = useAppStore((s) => s.activeGlobalEnvironmentId)
  const collectionVariables = useAppStore((s) => s.collectionVariables)
  const collectionVariablesMeta = useAppStore((s) => s.collectionVariablesMeta)
  const collectionSettings = useAppStore((s) => s.collectionSettings)
  const reportPersistenceFailure = useAppStore((s) => s.reportPersistenceFailure)

  const environmentState = useMemo(
    () => ({ environments, activeEnvironmentId }),
    [environments, activeEnvironmentId]
  )

  const scopeState = useMemo(
    () => ({ globalEnvironments, activeGlobalEnvironmentId, collectionVariables, collectionVariablesMeta }),
    [globalEnvironments, activeGlobalEnvironmentId, collectionVariables, collectionVariablesMeta]
  )

  const persist = useCallback((write) => {
    if (!useAppStore.getState().hydrated) return
    write().catch(reportPersistenceFailure)
  }, [reportPersistenceFailure])

  const saveFolders = useCallback((value) => persist(() => backend.saveFolders(value)), [backend, persist])
  const saveHistory = useCallback((value) => persist(() => backend.saveHistory(value)), [backend, persist])
  const saveCookies = useCallback((value) => persist(() => backend.saveCookies(value)), [backend, persist])
  const saveEnvironments = useCallback(
    (value) => persist(() => backend.saveEnvironments(value.environments, value.activeEnvironmentId)),
    [backend, persist]
  )

  const saveScopes = useCallback(
    (value) => persist(() => backend.saveScopes(value.globalEnvironments, value.activeGlobalEnvironmentId, value.collectionVariables, value.collectionVariablesMeta)),
    [backend, persist]
  )

  const saveCollectionSettings = useCallback((value) => persist(() => backend.saveCollectionSettings(value)), [backend, persist])

  useAutoSave(folders, saveFolders, DATA_SAVE_DELAY_MS)
  useAutoSave(requestHistory, saveHistory, DATA_SAVE_DELAY_MS)
  useAutoSave(cookies, saveCookies, DATA_SAVE_DELAY_MS)
  useAutoSave(environmentState, saveEnvironments, DATA_SAVE_DELAY_MS)
  useAutoSave(scopeState, saveScopes, DATA_SAVE_DELAY_MS)
  useAutoSave(collectionSettings, saveCollectionSettings, DATA_SAVE_DELAY_MS)
}

const noLink = () => null

export function LoadedWorkspace({ backend, onBack }) {
  useLayoutEffect(() => chooseInterfaceForFirstRun(store()), [])
  const isBasic = useIsBasicInterface()
  const requests = useAppStore((s) => s.requests)
  const folders = useAppStore((s) => s.folders)
  const flows = useAppStore((s) => s.flows)
  const requestHistory = useAppStore((s) => s.requestHistory)
  const environments = useAppStore((s) => s.environments)
  const tabs = useAppStore((s) => s.tabs)
  const activeTabId = useAppStore((s) => s.activeTabId)
  const variables = useAppStore(selectActiveVariables)
  const codeDialogOpen = useAppStore((s) => s.codeDialogOpen)
  const codeSnippets = useAppStore((s) => s.codeSnippets)
  const sentCodeSnippets = useAppStore((s) => s.sentCodeSnippets)
  const importDialogOpen = useAppStore((s) => s.importDialogOpen)
  const importDialogTab = useAppStore((s) => s.importDialogTab)
  const importDialogFolderId = useAppStore((s) => s.importDialogFolderId)
  const cookiesDialogOpen = useAppStore((s) => s.cookiesDialogOpen)
  const scanDialogOpen = useAppStore((s) => s.scanDialogOpen)
  const closeScanDialog = useAppStore((s) => s.closeScanDialog)
  const settingsDialogOpen = useAppStore((s) => s.settingsDialogOpen)
  const examplesDialogOpen = useAppStore((s) => s.examplesDialogOpen)
  const mockDialogOpen = useAppStore((s) => s.mockDialogOpen)
  const specDialog = useAppStore((s) => s.specDialog)
  const specLinks = useAppStore((s) => s.specLinks)
  const closeSpecDialog = useAppStore((s) => s.closeSpecDialog)
  const settings = useAppStore((s) => s.settings)
  const isRunnerOpen = useAppStore((s) => s.runner.isOpen)
  const runnerOpenings = useAppStore((s) => s.runner.openings)
  const isDependencyGraphOpen = useAppStore((s) => s.dependencyGraph.isOpen)
  const folderSettings = useAppStore((s) => s.folderSettings)
  const collectionSettings = useAppStore((s) => s.collectionSettings)
  const sharedOrder = useAppStore((s) => s.sharedOrder)
  const sharedVariables = useAppStore((s) => s.collectionVariables)
  const sharedVariablesMeta = useAppStore((s) => s.collectionVariablesMeta)
  const globalEnvironments = useAppStore((s) => s.globalEnvironments)
  const activeGlobalEnvironmentId = useAppStore((s) => s.activeGlobalEnvironmentId)
  const closeFolderSettings = useAppStore((s) => s.closeFolderSettings)
  const captureDialogOpen = useCaptureStore((s) => s.isOpen)
  const agentsDialogOpen = useAgentsStore((s) => s.isOpen)
  const loadTestDialogOpen = useLoadTestStore((s) => s.isOpen)
  const negativeDialogOpen = useNegativeStore((s) => s.isOpen)
  const monitorsDialogOpen = useMonitorStore((s) => s.isOpen)
  const aiDialog = useAiStore((s) => s.dialog !== null)
  const isAiOn = useAiEnabled()
  const isDialogOpen = useAppStore(selectIsDialogOpen) || aiDialog
  const sharedLink = useSyncExternalStore(subscribeToSharedLink, pendingSharedLink, noLink)
  const openLink = useSyncExternalStore(subscribeToOpenLink, currentOpenLink, noLink)

  const setActiveTab = useAppStore((s) => s.setActiveTab)
  const updateActiveRequest = useAppStore((s) => s.updateActiveRequest)
  const setActiveBodyDrafts = useAppStore((s) => s.setActiveBodyDrafts)
  const closeCodeDialog = useAppStore((s) => s.closeCodeDialog)
  const closeImportDialog = useAppStore((s) => s.closeImportDialog)
  const openCookiesDialog = useAppStore((s) => s.openCookiesDialog)
  const closeCookiesDialog = useAppStore((s) => s.closeCookiesDialog)
  const openSettingsDialog = useAppStore((s) => s.openSettingsDialog)
  const closeSettingsDialog = useAppStore((s) => s.closeSettingsDialog)
  const openCommandPalette = useAppStore((s) => s.openCommandPalette)
  const tabPlacement = usePreferences().tabPlacement
  const welcomeVisible = useAppStore((s) => s.welcomeVisible)
  const hideWelcome = useAppStore((s) => s.hideWelcome)
  const closeWelcome = useAppStore((s) => s.closeWelcome)

  const activeTab = useActiveTab()
  const activeRequest = activeTab.request
  const isSocket = useMemo(() => isSocketAddress(activeRequest.url, variables), [activeRequest.url, variables])
  const socketStatus = useSocketStore((state) => selectSession(activeTab.id)(state).status)
  const isLoading = activeTab.pendingId !== null
  const isFlow = isFlowTab(activeTab)
  const isSpec = isSpecTab(activeTab)
  const besideTab = useAppStore((s) => s.tabs.find((tab) => tab.id === s.besideTabId && tab.id !== s.activeTabId))
  const setBesideTab = useAppStore((s) => s.setBesideTab)
  const showsWelcome = welcomeVisible && !isDocumentTab(activeTab) && isBlankRequest(activeRequest) && activeTab.response === null && !isLoading

  useEffect(() => {
    if (welcomeVisible && !showsWelcome) closeWelcome()
  }, [welcomeVisible, showsWelcome, closeWelcome])

  useOnboardingCompletion()

  const isFrameless = useFramelessWindow(backend.windowFrame)
  const showsResizeGrip = useAdjustableWindow(backend.windowFrame)
  const actions = useMemo(() => createWorkspaceActions(backend), [backend])
  const toggleSidebar = useCallback(() => actions.runCommand("toggleSidebar"), [actions])
  const exportWorkspace = useCallback(() => actions.runCommand("export"), [actions])
  const gettingStarted = useMemo(() => (showsWelcome ? null : <GettingStartedButton onBegin={actions.beginOnboardingStep} />), [showsWelcome, actions])
  useEffect(() => {
    installFeatureAccess(actions.features)
    return releaseFeatureAccess
  }, [actions])
  useEffect(() => {
    installEditorCommands(actions.runCommand)
    return releaseEditorCommands
  }, [actions])
  useSharedSecretConnections(actions.secrets)
  const resolvedVariables = useAppStore(selectResolvedVariables)
  const variablesMap = useMemo(() => exportableVariables(resolvedVariables), [resolvedVariables])
  const variablesFor = useCallback((folderId) => exportableVariables(resolvedVariablesFor(useAppStore.getState(), folderId)), [])
  const shareableEnvironments = useMemo(() => withoutSecretValues(environments), [environments])
  const shareableGlobals = useMemo(
    () => withoutSecretValues(activeFirst(globalEnvironments, activeGlobalEnvironmentId)),
    [globalEnvironments, activeGlobalEnvironmentId]
  )
  const shareableFolders = useMemo(() => foldersWithoutSecrets(folders), [folders])
  const exportableFlows = useMemo(() => flows.map((flow) => withReferenceNames(flow, requestCatalog(requests, folders), flows)), [flows, requests, folders])
  const shareableVariables = useMemo(
    () => ({ variables: listWithoutSecrets(sharedVariables, sharedVariablesMeta), meta: sharedVariablesMeta }),
    [sharedVariables, sharedVariablesMeta]
  )
  const openNewTab = useCallback(() => actions.newRequest(), [actions])
  const disconnectSocket = useCallback(() => actions.sockets.disconnect(activeTab.id), [actions, activeTab.id])
  const scannedCollection = useMemo(
    () => ({ requests, folders: shareableFolders, environments: shareableEnvironments, variables: shareableVariables.variables, settings: collectionSettings }),
    [requests, shareableFolders, shareableEnvironments, shareableVariables, collectionSettings]
  )
  const goToRequest = useCallback((requestId) => {
    closeScanDialog()
    closeImportDialog()
    actions.goToRequest(requestId)
  }, [actions, closeScanDialog, closeImportDialog])

  const shownTabId = activeTab.id
  const canSwitchView = !isSocket && (!isBasic || viewOf(activeTab) === VIEW_VARIABLES)
  const view = isSocket ? VIEW_FULL : viewOf(activeTab)
  const changeView = useCallback((next) => store().patchTab(shownTabId, { view: next }), [shownTabId])
  const openFullEditor = useCallback(() => changeView(VIEW_FULL), [changeView])
  const openVarsTab = useCallback(() => store().openEditorPanel(shownTabId, VARS_PANEL), [shownTabId])
  const changeFormValue = useCallback((saved, value) => store().setTabFormValue(shownTabId, saved.key, formValueEntry(saved, value)), [shownTabId])
  const resetForm = useCallback(() => store().resetTabForm(shownTabId), [shownTabId])

  const setJsonDepth = useCallback((jsonDepth) => updateActiveRequest({ jsonDepth }), [updateActiveRequest])
  const updateField = useCallback((field, value) => updateActiveRequest({ [field]: value }), [updateActiveRequest])
  const fieldHandlers = useRequestFieldHandlers(updateField)

  const shortcuts = useMemo(() => createShortcutHandlers(actions, isAiOn), [actions, isAiOn])

  useShortcuts(shortcuts, !isDialogOpen && !sharedLink && !openLink)
  useEffect(watchPaneFocus, [])
  useEffect(returnFocusFromClosedSidebar, [])
  usePersistence(backend)
  useEffect(() => actions.storage?.followDisk(), [actions])
  useEffect(() => {
    if (!actions.storage || !backend.storage) return undefined
    return handleOpenedPaths(createOpenedPathHandler({ storage: backend.storage, storageActions: actions.storage, goToRequest: actions.goToRequest }))
  }, [actions, backend])
  useEffect(() => actions.startKeepingResponses(), [actions])
  useEffect(() => startSpecWatch(actions.openapi), [actions])
  useEffect(() => {
    actions.mock.resume()
    actions.capture.resume()
  }, [actions])

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      <button type="button" onClick={skipToMain} className="skip-link text-xs font-medium">{APP_TEXT.skipToRequest}</button>
      <AppHeader
        storage={actions.storage}
        windowFrame={backend.windowFrame}
        onImport={actions.openImport}
        onOpenCommands={openCommandPalette}
        onToggleSidebar={toggleSidebar}
        onOpenCookies={openCookiesDialog}
        onOpenSettings={openSettingsDialog}
        onOpenMock={actions.mock.open}
        onOpenCapture={actions.capture.open}
        onBack={onBack}
        gettingStarted={gettingStarted}
      />

      <ProtectedStrip />

      <div className="relative flex min-h-0 flex-1">
        <SidebarSlot
          folders={folders}
          requests={requests}
          requestHistory={requestHistory}
          activeRequestId={activeRequest.id}
          actions={actions}
          tabs={tabs}
          activeTabId={activeTabId}
          onTabSelect={setActiveTab}
          onTabClose={actions.closeTab}
        />

        <main tabIndex={-1} className="flex min-w-0 flex-1 flex-col">
          {tabPlacement === "bar" && (
            <TabBar
              tabs={tabs}
              activeTabId={activeTabId}
              requests={requests}
              actions={actions}
              onTabSelect={setActiveTab}
              onTabClose={actions.closeTab}
              onNewTab={openNewTab}
            />
          )}

          <DiskChangeNotice />

          {isSpec && (
            <Suspense fallback={<AppSkeleton />}>
              <SpecView tab={activeTab} actions={actions.specs} />
            </Suspense>
          )}
          {isFlow && (
            <Suspense fallback={<AppSkeleton />}>
              <FlowView tab={activeTab} actions={actions.flows} EditorComponent={CodeEditor} />
            </Suspense>
          )}
          {!isFlow && !isSpec && (
            <>
              <RequestBar
                activeRequest={activeRequest}
                {...fieldHandlers}
                onUpdateRequest={updateActiveRequest}
                onSend={actions.send}
                view={view}
                onViewChange={canSwitchView ? changeView : null}
                onCancel={actions.cancel}
                onSave={actions.save}
                onGenerateCode={actions.generateCode}
                onLoadTest={!isBasic && actions.loadTest.isAvailable && isLoadTestable(activeRequest) ? actions.loadTest.open : null}
                onPasteCurl={actions.pasteCurl}
                onDisconnect={disconnectSocket}
                socketStatus={isSocket ? socketStatus : null}
                loading={isLoading}
              />
              <LastChangeLine git={actions.storage?.git} kind={TARGET_REQUEST} id={activeRequest.id} className="border-b border-border px-3 py-1" />

              {showsWelcome ? <WelcomePanel actions={actions} relay={backend.relay} onDismiss={hideWelcome} /> : <div className="flex min-h-0 flex-1">
                <div className="response-area flex min-h-0 min-w-0 flex-1">
                <div className="response-split flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden">
                  <section aria-label={APP_TEXT.requestSection} data-pane="request" className="flex min-h-[232px] flex-1 flex-col max-sm:min-h-36">
                    {view === VIEW_VARIABLES ? (
                      <VariablesView tab={activeTab} onChange={changeFormValue} onReset={resetForm} onSend={actions.send} onOpenEditor={openFullEditor} onOpenVars={openVarsTab} />
                    ) : <RequestTabs
                      tabId={activeTab.id}
                      activeRequest={activeRequest}
                      bodyDrafts={activeTab.bodyDrafts}
                      onUpdateRequest={updateActiveRequest}
                      onBodyDraftsChange={setActiveBodyDrafts}
                      variables={variables}
                      response={activeTab.response}
                      extraction={activeTab.extraction}
                      tokenRequest={activeTab.tokenRequest}
                      schema={activeTab.schema}
                      grpcSchema={activeTab.grpcSchema}
                      mcpCatalog={activeTab.mcpCatalog}
                      actions={actions}
                      EditorComponent={CodeEditor}
                    />}
                  </section>

                  {!isSocketOnly(activeTab) && <ErrorBoundary key={activeTab.id} scope={SCOPE_PANEL}><ResponsePanel
                    tabId={activeTab.id}
                    response={activeTab.response}
                    history={activeTab.responses}
                    tests={activeTab.tests}
                    loading={isLoading}
                    jsonDepth={activeRequest.jsonDepth}
                    method={activeRequest.method}
                    onJsonDepthChange={setJsonDepth}
                    onDownload={actions.download}
                    onSaveSent={actions.saveSentBody}
                    onExportHar={actions.exportHistoryHar}
                    onExportCalls={actions.exportCalls}
                    onReadKept={actions.readKeptResponse}
                    preferredResponse={activeTab.keptChoice}
                    onForgetKept={actions.forgetKeptResponse}
                    onRemoveHistory={actions.removeHistoryEntry}
                    onOpenSent={actions.openSentRequest}
                    onShowPast={actions.showPastRequest}
                    onLeavePast={actions.leavePastRequest}
                    onSaveExample={actions.examples.saveResponse}
                    onExplain={isAiOn ? () => actions.ai.start(TASK_EXPLAIN) : null}
                    onTrust={actions.storage?.confirmTrustAndSend}
                    onRetry={actions.send}
                  /></ErrorBoundary>}
                </div>
                </div>
                {besideTab && <BesideResponse tab={besideTab} onClose={() => setBesideTab('')} onExportCalls={actions.exportCalls} onReadKept={actions.readKeptResponse} />}
              </div>}
            </>
          )}
        </main>
      </div>

      <Suspense fallback={<DialogPending />}>
        {codeDialogOpen && codeSnippets && (
          <CodeSnippetDialog snippets={codeSnippets} sentSnippets={sentCodeSnippets} onSaveFile={actions.saveTextFile} onClose={closeCodeDialog} />
        )}
        {importDialogOpen && (
          <ImportExportDialog
            initialTab={importDialogTab}
            shareFolderId={importDialogFolderId}
            shareLinkBase={actions.shareLinkBase}
            requests={requests}
            folders={shareableFolders}
            environments={shareableEnvironments}
            globals={shareableGlobals}
            collectionVariables={shareableVariables}
            variables={variablesMap}
            variablesFor={variablesFor}
            settings={collectionSettings}
            sharedOrder={sharedOrder}
            flows={exportableFlows}
            onImport={actions.importData}
            onImportShared={actions.importShared}
            openapi={actions.openapi}
            importer={actions.importer}
            scan={actions.scan}
            onGoToRequest={goToRequest}
            onSaveBase64={actions.saveBase64File}
            onPickSpecFile={actions.canConfigureNetwork ? actions.pickFile : null}
            onSaveFile={actions.saveTextFile}
            onClose={closeImportDialog}
          />
        )}
        {sharedLink && <IncomingShareDialog reference={sharedLink} onImport={actions.importShared} onClose={forgetSharedLink} />}
        {openLink?.file && (
          <OpenFileDialog key={openLink.serial} file={openLink.file} importer={actions.importer} onImport={actions.importShared} onClose={dismissOpenLink} />
        )}
        {openLink && !openLink.file && (
          <OpenLinkDialog link={openLink} fetchLink={backend.fetchLink} importer={actions.importer} onImport={actions.importShared} onClose={dismissOpenLink} />
        )}
        {cookiesDialogOpen && <CookiesDialog onClose={closeCookiesDialog} />}
        {scanDialogOpen && <ScanDialog scan={actions.scan} collection={scannedCollection} onGoToRequest={goToRequest} onClose={closeScanDialog} />}
        {settingsDialogOpen && <NetworkDialog settings={settings} actions={actions} onClose={closeSettingsDialog} />}
        {examplesDialogOpen && <ExamplesDialog request={activeRequest} actions={actions.examples} EditorComponent={CodeEditor} />}
        {specDialog?.mode === "view" && <SpecViewer dialog={specDialog} actions={actions.openapi} onClose={closeSpecDialog} />}
        {specDialog?.mode === "diff" && <SpecDiffDialog dialog={specDialog} actions={actions.openapi} onClose={closeSpecDialog} />}
        {specDialog?.mode === "sync" && <SpecSyncDialog dialog={specDialog} link={specLinks[specDialog.folderId]} actions={actions.openapi} onClose={closeSpecDialog} />}
        {folderSettings && <FolderSettings backend={backend} onTestProxy={actions.testProxy} git={actions.storage?.git} comments={actions.storage?.comments} scope={folderSettings} EditorComponent={CodeEditor} onClose={closeFolderSettings} />}
        {aiDialog && <AiDialog actions={actions.ai} />}
        {isDependencyGraphOpen && <DependencyGraphDialog folders={folders} requests={requests} actions={actions} />}
      </Suspense>

      {mockDialogOpen && <DialogSuspense><MockServerDialog folders={folders} requests={requests} actions={actions.mock} /></DialogSuspense>}
      {captureDialogOpen && <DialogSuspense><CaptureDialog folders={folders} requests={requests} onTrust={actions.storage?.confirmTrust} actions={actions.capture} /></DialogSuspense>}
      {agentsDialogOpen && <DialogSuspense><AgentsDialog requests={requests} actions={actions} /></DialogSuspense>}
      {loadTestDialogOpen && <DialogSuspense><LoadTestDialog actions={actions.loadTest} /></DialogSuspense>}
      {negativeDialogOpen && <DialogSuspense><NegativeDialog folders={folders} actions={actions.negative} /></DialogSuspense>}
      {monitorsDialogOpen && <DialogSuspense><MonitorsDialog actions={actions.monitors} /></DialogSuspense>}
      {isRunnerOpen && <DialogSuspense><RunnerDialog key={runnerOpenings} folders={folders} requests={requests} actions={actions} /></DialogSuspense>}

      {isFrameless && <WindowEdges />}
      <StatusBar
        showsResizeGrip={showsResizeGrip}
        tools={actions}
        updates={backend.updates}
        remindsExport={actions.backups?.remindsExport}
        onExport={exportWorkspace}
      />

      <div className={CORNER_STACK}>
        <NoticeToast />
        <TourCard isHidden={isDialogOpen} />
      </div>

      <AppDialogs onCommand={actions.runCommand} git={actions.storage?.git} secrets={actions.secrets} processEnv={actions.processEnv} listFonts={backend.listInstalledFonts} windowFrame={backend.windowFrame} hasWorkspaces={Boolean(actions.storage)} isAiOn={isAiOn} ai={actions.ai} trash={actions.trash} backups={actions.backups} relay={backend.relay} updates={backend.updates} />
    </div>
  )
}

export function Workspace({ backend, onBack, onShown }) {
  const { isHydrated, failure, retry } = useStoredData(backend)
  useDocumentLanguage()
  const isShown = useDeferredValue(isHydrated)
  useEffect(() => (isShown ? prefetchEditorWhenIdle(loadCodeEditor) : undefined), [isShown])
  useLayoutEffect(() => {
    if (isShown || failure) onShown?.()
  }, [isShown, failure, onShown])
  if (failure) return <LoadFailure reason={failure} onRetry={retry} />
  if (!isShown) return <AppSkeleton />
  return <LoadedWorkspace backend={backend} onBack={onBack} />
}
