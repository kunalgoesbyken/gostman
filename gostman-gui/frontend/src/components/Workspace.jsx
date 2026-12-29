import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useState } from "react"
import { AlertTriangle } from "lucide-react"
import { installFeatureAccess, releaseFeatureAccess } from "../lib/features/featureAccess"
import { installEditorCommands, releaseEditorCommands } from "../lib/request/editorCommands"
import { Sidebar } from "./sidebar/Sidebar"
import { DiskChangeNotice } from "./git/DiskChangeNotice"
import { UnreachableNotice } from "./git/UnreachableNotice"
import { ActiveTabPane } from "./shell/ActiveTabPane"
import { AppDialogs } from "./shell/AppDialogs"
import { AppHeader } from "./shell/AppHeader"
import { NoticeToast } from "./shell/NoticeToast"
import { ProtectedStrip } from "./variables/ProtectedStrip"
import { TourCard } from "./shell/TourCard"
import { StatusBar } from "./shell/StatusBar"
import { WindowEdges, useAdjustableWindow, useFramelessWindow } from "./shell/WindowResize"
import { TabBar } from "./tabs/TabBar"
import { AppSkeleton } from "./shell/AppSkeleton"
import { Button } from "./ui/button"
import { ErrorBoundary, SCOPE_PANEL } from "./shell/ErrorBoundary"
import { EmptyState } from "./ui/emptyState"
import { GettingStartedButton, useOnboardingCompletion } from "./shell/GettingStarted"
import { WorkspaceDialogs, useIncomingLinks } from "./shell/WorkspaceDialogs"
import { loadCodeEditor } from "./shell/lazyCodeEditor"
import { restoreTabDrafts, selectActiveRequestId, selectShowsWelcome, useAppStore } from "../store/appStore"
import { useAutoSave } from "../hooks/useAutoSave"
import { useUnsavedReporting } from "../hooks/useUnsavedReporting"
import { useDocumentLanguage } from "../hooks/useDocumentLanguage"
import { useShortcuts } from "../hooks/useShortcuts"
import { useIsDialogOpen } from "../hooks/useIsDialogOpen"
import { useSharedSecretConnections } from "../hooks/useSecretConnections"
import { chooseInterfaceForFirstRun } from "../lib/appearance/firstRunInterface"
import { usePreferences } from "../lib/appearance/preferences"
import { useAiEnabled } from "../lib/ai/session"
import { TASK_EXPLAIN, TASK_REQUEST } from "../lib/ai/tasks"
import { isNarrowViewport, rememberedSidebarWidth, sidebarWidthStyle } from "../lib/shell/layout"
import { createOpenedPathHandler } from "../lib/storage/openedPathActions"
import { handleOpenedPaths } from "../lib/storage/openedPaths"
import { startSpecWatch } from "../lib/specs/specWatch"
import { createWorkspaceActions } from "../lib/workspaceActions"
import { prefetchEditorWhenIdle } from "../lib/routePrefetch"
import { PANE_ADDRESS, PANE_SIDEBAR, cyclePane, focusAddress, focusPane, isCancelContext, paneElement, watchPaneFocus } from "../lib/shell/panes"
import { SIDEBAR_TEXT } from "../lib/tree/sidebarText"
import { DATA_TEXT } from "../lib/dataText"
import { APP_TEXT } from "../lib/appText"
import { WORKSPACE_TEXT } from "../lib/storage/workspaceText"
import { NETWORK_TEXT } from "../lib/auth/networkText"
import { takeDataDeleted } from "../lib/storage/storage"
import { SAVE } from "../lib/storage/saveHealth"
import { messageOf } from "../lib/response/responseError"
import { watchRemovedSecrets } from "../lib/secrets/forgetSecrets"
import { REACH_IDLE, isUnchanged, markSaved, watchLoads } from "../lib/storage/unsavedEdits"

const DATA_SAVE_DELAY_MS = 400
const SIDEBAR_FAILURE = "w-72 max-w-full shrink-0 self-start border-b border-e md:w-[var(--sidebar-width)] max-md:absolute max-md:start-0 max-md:top-0 max-md:z-30 max-md:shadow-lg"
const TAB_BAR_FAILURE = "border-b"
const DIALOGS_FAILURE = "fixed inset-x-4 bottom-12 z-[60] rounded-md border shadow-lg sm:inset-x-auto sm:start-4 sm:w-96"
const CORNER_ANCHOR = "relative z-[60] h-0 shrink-0"
const CORNER_STACK = "pointer-events-none absolute inset-x-4 bottom-0 flex flex-col gap-2 pb-2 sm:inset-x-auto sm:end-4 sm:items-end sm:pb-4 [&>*]:pointer-events-auto"

const store = () => useAppStore.getState()

function skipToMain() {
  const main = document.querySelector("main")
  focusAddress()
  if (!main.contains(document.activeElement)) main.focus()
}

function SidebarSlot({ actions }) {
  const isSidebarOpen = useAppStore((s) => s.isSidebarOpen)
  const folders = useAppStore((s) => s.folders)
  const requests = useAppStore((s) => s.requests)
  const requestHistory = useAppStore((s) => s.requestHistory)
  const activeRequestId = useAppStore(selectActiveRequestId)
  const setActiveTab = useAppStore((s) => s.setActiveTab)
  const closeSidebar = () => actions.runCommand("toggleSidebar")
  if (!isSidebarOpen) return null
  return (
    <>
      <button
        type="button"
        tabIndex={-1}
        aria-label={SIDEBAR_TEXT.close}
        onClick={closeSidebar}
        className="absolute inset-0 z-20 bg-black/40 md:hidden"
      />
      <ErrorBoundary scope={SCOPE_PANEL} compact style={sidebarWidthStyle(rememberedSidebarWidth())} className={SIDEBAR_FAILURE} onClose={closeSidebar}>
        <Sidebar
          folders={folders}
          requests={requests}
          requestHistory={requestHistory}
          activeRequestId={activeRequestId}
          actions={actions}
          onTabSelect={setActiveTab}
          onTabClose={actions.closeTab}
        />
      </ErrorBoundary>
    </>
  )
}

function TabBarSlot({ actions }) {
  const tabPlacement = usePreferences().tabPlacement
  const tabs = useAppStore((s) => s.tabs)
  const activeTabId = useAppStore((s) => s.activeTabId)
  const requests = useAppStore((s) => s.requests)
  const setActiveTab = useAppStore((s) => s.setActiveTab)
  const openNewTab = useCallback(() => actions.newRequest(), [actions])
  if (tabPlacement !== "bar") return null
  return (
    <TabBar
      tabs={tabs}
      activeTabId={activeTabId}
      requests={requests}
      actions={actions}
      onTabSelect={setActiveTab}
      onTabClose={actions.closeTab}
      onNewTab={openNewTab}
    />
  )
}

const isDisplayed = (element) => element.getClientRects().length > 0

function focusSidebarSearch() {
  if (!store().isSidebarOpen) store().toggleSidebar()
  requestAnimationFrame(() => [...(paneElement(PANE_SIDEBAR)?.querySelectorAll("input[type=search]") ?? [])].find(isDisplayed)?.focus())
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

const isPending = (state) => state.tabs.some((tab) => tab.id === state.activeTabId && tab.pendingId)

const createShortcutHandlers = (actions, isAiOn) => {
  const handlers = {
    commandPalette: () => store().openCommandPalette(),
    findRequest: () => store().openCommandPalette("requests"),
    shortcutsHelp: () => store().openShortcutsDialog(),
    openPreferences: () => store().openPreferencesDialog(),
    newRequest: () => actions.newRequest(),
    saveRequest: actions.save,
    saveAll: actions.saveAll,
    sendRequest: actions.send,
    cancelRequest: (_position, event) => (isPending(store()) && isCancelContext(event) ? actions.cancel() : false),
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

function LoadFailure({ reason, recovery, onRetry }) {
  const [restoreProblem, setRestoreProblem] = useState("")
  const restore = async () => {
    try {
      await recovery.restoreNewest()
      store().showNotice(APP_TEXT.loadFailure.restored)
      setRestoreProblem("")
      onRetry()
    } catch (error) {
      setRestoreProblem(APP_TEXT.loadFailure.restoreFailed(messageOf(error)))
    }
  }
  const description = (
    <>
      <span className="block">{APP_TEXT.loadFailure.description(reason)}</span>
      {restoreProblem && <span className="mt-1 block">{restoreProblem}</span>}
    </>
  )
  return (
    <div className="h-dvh overflow-y-auto bg-background">
      <EmptyState
        icon={AlertTriangle}
        title={APP_TEXT.loadFailure.title}
        description={description}
        action={(
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={onRetry}>{APP_TEXT.loadFailure.retry}</Button>
            {recovery && <Button variant="outline" onClick={restore}>{APP_TEXT.loadFailure.restore}</Button>}
            {recovery && <Button variant="outline" onClick={() => recovery.openDataFolder()}>{APP_TEXT.loadFailure.openFolder}</Button>}
          </div>
        )}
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
      if (data.networkFailed) showNotice(NETWORK_TEXT.globalFailedNotice)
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

  const environmentState = useMemo(
    () => ({ environments, activeEnvironmentId }),
    [environments, activeEnvironmentId]
  )

  const scopeState = useMemo(
    () => ({ globalEnvironments, activeGlobalEnvironmentId, collectionVariables, collectionVariablesMeta }),
    [globalEnvironments, activeGlobalEnvironmentId, collectionVariables, collectionVariablesMeta]
  )

  const persist = useCallback(async (write, isInFolder = false, saved) => {
    const { hydrated, workspaceStatus, reachState } = useAppStore.getState()
    if (!hydrated) return false
    if (isInFolder && reachState !== REACH_IDLE) return false
    if (isInFolder && isUnchanged(saved)) return true
    if (isInFolder && workspaceStatus.unreachable) throw new Error(WORKSPACE_TEXT.unreachable(workspaceStatus.name, workspaceStatus.path))
    await write()
    markSaved(saved)
    return true
  }, [])

  const saveFolders = useCallback((value) => persist(() => backend.saveFolders(value), true, { folders: value }), [backend, persist])
  const saveHistory = useCallback((value) => persist(() => backend.saveHistory(value)), [backend, persist])
  const saveCookies = useCallback((value) => persist(() => backend.saveCookies(value)), [backend, persist])
  const saveEnvironments = useCallback(
    (value) => persist(() => backend.saveEnvironments(value.environments, value.activeEnvironmentId), true, value),
    [backend, persist]
  )

  const saveScopes = useCallback(
    (value) => persist(() => backend.saveScopes(value.globalEnvironments, value.activeGlobalEnvironmentId, value.collectionVariables, value.collectionVariablesMeta), true, value),
    [backend, persist]
  )

  const saveCollectionSettings = useCallback((value) => persist(() => backend.saveCollectionSettings(value), true, { collectionSettings: value }), [backend, persist])

  useAutoSave(SAVE.folders, folders, saveFolders, DATA_SAVE_DELAY_MS)
  useAutoSave(SAVE.history, requestHistory, saveHistory, DATA_SAVE_DELAY_MS)
  useAutoSave(SAVE.cookies, cookies, saveCookies, DATA_SAVE_DELAY_MS)
  useAutoSave(SAVE.environments, environmentState, saveEnvironments, DATA_SAVE_DELAY_MS)
  useAutoSave(SAVE.scopes, scopeState, saveScopes, DATA_SAVE_DELAY_MS)
  useAutoSave(SAVE.collectionSettings, collectionSettings, saveCollectionSettings, DATA_SAVE_DELAY_MS)
  useUnsavedReporting(backend)
}

function PersistenceHost({ backend }) {
  usePersistence(backend)
  return null
}

function WelcomeGate() {
  const welcomeVisible = useAppStore((s) => s.welcomeVisible)
  const showsWelcome = useAppStore(selectShowsWelcome)
  const closeWelcome = useAppStore((s) => s.closeWelcome)
  useEffect(() => {
    if (welcomeVisible && !showsWelcome) closeWelcome()
  }, [welcomeVisible, showsWelcome, closeWelcome])
  return null
}

function GettingStartedSlot({ actions }) {
  const showsWelcome = useAppStore(selectShowsWelcome)
  return showsWelcome ? null : <GettingStartedButton onBegin={actions.beginOnboardingStep} />
}

export function LoadedWorkspace({ backend, onBack }) {
  useLayoutEffect(() => chooseInterfaceForFirstRun(store()), [])
  const isAiOn = useAiEnabled()
  const isDialogOpen = useIsDialogOpen()
  const { sharedLink, openLink } = useIncomingLinks()
  const openCommandPalette = useAppStore((s) => s.openCommandPalette)
  const openCookiesDialog = useAppStore((s) => s.openCookiesDialog)
  const openSettingsDialog = useAppStore((s) => s.openSettingsDialog)

  useOnboardingCompletion()

  const isFrameless = useFramelessWindow(backend.windowFrame)
  const showsResizeGrip = useAdjustableWindow(backend.windowFrame)
  const actions = useMemo(() => createWorkspaceActions(backend, useAppStore), [backend])
  useEffect(() => actions.start(), [actions])
  const toggleSidebar = useCallback(() => actions.runCommand("toggleSidebar"), [actions])
  const closeDialogs = useCallback(() => {
    store().closeDialogs()
    actions.ai.cancel()
  }, [actions])
  const exportWorkspace = useCallback(() => actions.runCommand("export"), [actions])
  const gettingStarted = useMemo(() => <GettingStartedSlot actions={actions} />, [actions])
  useEffect(() => {
    installFeatureAccess(actions.features)
    return releaseFeatureAccess
  }, [actions])
  useEffect(() => {
    installEditorCommands(actions.runCommand)
    return releaseEditorCommands
  }, [actions])
  useSharedSecretConnections(actions.secrets)

  const shortcuts = useMemo(() => createShortcutHandlers(actions, isAiOn), [actions, isAiOn])

  useShortcuts(shortcuts, !isDialogOpen && !sharedLink && !openLink)
  useEffect(watchPaneFocus, [])
  useEffect(returnFocusFromClosedSidebar, [])
  useEffect(() => actions.storage?.followDisk(), [actions])
  useEffect(() => actions.otherTabs?.follow(), [actions])
  useEffect(() => actions.storage?.followReach(), [actions])
  useEffect(() => watchRemovedSecrets(useAppStore, backend.forgetSecrets), [backend])
  useEffect(() => watchLoads(useAppStore), [])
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
      <PersistenceHost backend={backend} />
      <WelcomeGate />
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
        <SidebarSlot actions={actions} />

        <main tabIndex={-1} className="flex min-w-0 flex-1 flex-col">
          <ErrorBoundary scope={SCOPE_PANEL} compact className={TAB_BAR_FAILURE}>
            <TabBarSlot actions={actions} />
          </ErrorBoundary>

          <UnreachableNotice storage={actions.storage} />
          <DiskChangeNotice />

          <ActiveTabPane backend={backend} actions={actions} />
        </main>
      </div>

      <ErrorBoundary scope={SCOPE_PANEL} compact className={DIALOGS_FAILURE} onClose={closeDialogs}>
        <WorkspaceDialogs backend={backend} actions={actions} />
        <AppDialogs onCommand={actions.runCommand} git={actions.storage?.git} secrets={actions.secrets} processEnv={actions.processEnv} listFonts={backend.listInstalledFonts} windowFrame={backend.windowFrame} hasWorkspaces={Boolean(actions.storage)} isAiOn={isAiOn} ai={actions.ai} trash={actions.trash} backups={actions.backups} relay={backend.relay} updates={backend.updates} />
      </ErrorBoundary>

      {isFrameless && <WindowEdges />}
      <div className={CORNER_ANCHOR}>
        <div className={CORNER_STACK}>
          <NoticeToast />
        </div>
      </div>
      <TourCard />
      <StatusBar
        showsResizeGrip={showsResizeGrip}
        tools={actions}
        updates={backend.updates}
        remindsExport={actions.backups?.remindsExport}
        onExport={exportWorkspace}
      />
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
  if (failure) return <LoadFailure reason={failure} recovery={backend.recovery} onRetry={retry} />
  if (!isShown) return <AppSkeleton />
  return <LoadedWorkspace backend={backend} onBack={onBack} />
}
