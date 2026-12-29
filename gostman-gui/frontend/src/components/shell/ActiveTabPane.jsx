import { Suspense, useCallback, useMemo } from "react"
import { LastChangeLine } from "../git/LastChangeLine"
import { TARGET_REQUEST } from "../../lib/comments/commentsSession"
import { RequestBar } from "../request/RequestBar"
import { RequestTabs } from "../request/RequestTabs"
import { BesideResponse } from "../response/BesideResponse"
import { ResponsePanel } from "../response/panel/ResponsePanel"
import { VariablesView } from "../variables/VariablesView"
import { ErrorBoundary, SCOPE_PANEL } from "./ErrorBoundary"
import { AppSkeleton } from "./AppSkeleton"
import { WelcomePanel } from "./WelcomePanel"
import { CodeEditor } from "./lazyCodeEditor"
import { isFlowTab, isSpecTab, selectActiveVariables, selectShowsWelcome, useActiveTab, useAppStore } from "../../store/appStore"
import { useRequestFieldHandlers } from "../../hooks/useRequestFieldHandlers"
import { useIsBasicInterface } from "../../lib/appearance/preferences"
import { isLoadTestable } from "../../lib/run/loadTestSession"
import { useAiEnabled } from "../../lib/ai/session"
import { TASK_EXPLAIN } from "../../lib/ai/tasks"
import { VIEW_FULL, VIEW_VARIABLES, viewOf } from "../../lib/request/requestView"
import { VARS_PANEL } from "../../lib/request/requestSections"
import { formValueEntry } from "../../lib/variables/variablesForm"
import { isSocketURL } from "../../lib/realtime/socketUrl"
import { SOCKET_IDLE, isSocketAddress, selectSession, useSocketStore } from "../../lib/realtime/socketSessions"
import { STREAM_IDLE, selectGrpcStream, useGrpcStreamStore } from "../../lib/grpc/grpcSessions"
import { APP_TEXT } from "../../lib/appText"
import { lazyNamed } from "../../lib/shell/lazyNamed"

const FlowView = lazyNamed(() => import("../flows/FlowView"), "FlowView")
const SpecView = lazyNamed(() => import("../specs/SpecView"), "SpecView")

const store = () => useAppStore.getState()

const isSocketOnly = (tab) => isSocketURL(tab.request.url) && !tab.response

export function ActiveTabPane({ backend, actions }) {
  const isBasic = useIsBasicInterface()
  const isAiOn = useAiEnabled()
  const activeTab = useActiveTab()
  const variables = useAppStore(selectActiveVariables)
  const showsWelcome = useAppStore(selectShowsWelcome)
  const besideTab = useAppStore((s) => s.tabs.find((tab) => tab.id === s.besideTabId && tab.id !== s.activeTabId))
  const setBesideTab = useAppStore((s) => s.setBesideTab)
  const updateActiveRequest = useAppStore((s) => s.updateActiveRequest)
  const setActiveBodyDrafts = useAppStore((s) => s.setActiveBodyDrafts)
  const hideWelcome = useAppStore((s) => s.hideWelcome)

  const activeRequest = activeTab.request
  const isSocket = useMemo(() => isSocketAddress(activeRequest.url, variables), [activeRequest.url, variables])
  const socketStatus = useSocketStore((state) => selectSession(activeTab.id)(state).status)
  const streamStatus = useGrpcStreamStore((state) => selectGrpcStream(activeTab.id)(state).status)
  const hasOpenSession = (isSocket && socketStatus !== SOCKET_IDLE) || streamStatus !== STREAM_IDLE
  const isLoading = activeTab.pendingId !== null
  const isFlow = isFlowTab(activeTab)
  const isSpec = isSpecTab(activeTab)

  const shownTabId = activeTab.id
  const canSwitchView = !isSocket && (!isBasic || viewOf(activeTab) === VIEW_VARIABLES)
  const view = isSocket ? VIEW_FULL : viewOf(activeTab)
  const changeView = useCallback((next) => store().patchTab(shownTabId, { view: next }), [shownTabId])
  const openFullEditor = useCallback(() => changeView(VIEW_FULL), [changeView])
  const openVarsTab = useCallback(() => store().openEditorPanel(shownTabId, VARS_PANEL), [shownTabId])
  const changeFormValue = useCallback((saved, value) => store().setTabFormValue(shownTabId, saved.key, formValueEntry(saved, value)), [shownTabId])
  const resetForm = useCallback(() => store().resetTabForm(shownTabId), [shownTabId])
  const disconnectSocket = useCallback(() => actions.sockets.disconnect(shownTabId), [actions, shownTabId])

  const updateShownRequest = useCallback((updates) => store().updateTabRequest(shownTabId, updates), [shownTabId])
  const explain = useCallback(() => actions.ai.start(TASK_EXPLAIN), [actions])
  const setJsonDepth = useCallback((jsonDepth) => updateActiveRequest({ jsonDepth }), [updateActiveRequest])
  const updateField = useCallback((field, value) => updateActiveRequest({ [field]: value }), [updateActiveRequest])
  const fieldHandlers = useRequestFieldHandlers(updateField)

  if (isSpec) {
    return (
      <Suspense fallback={<AppSkeleton />}>
        <SpecView tab={activeTab} actions={actions.specs} />
      </Suspense>
    )
  }
  if (isFlow) {
    return (
      <Suspense fallback={<AppSkeleton />}>
        <FlowView tab={activeTab} actions={actions.flows} EditorComponent={CodeEditor} />
      </Suspense>
    )
  }
  return (
    <>
      <RequestBar
        activeRequest={activeRequest}
        {...fieldHandlers}
        onProtocolChange={actions.chooseProtocol}
        canSendRawSockets={actions.canSendRawSockets}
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
        hasOpenSession={hasOpenSession}
        loading={isLoading}
      />
      <LastChangeLine git={actions.storage?.git} kind={TARGET_REQUEST} id={activeRequest.id} className="border-b border-border px-3 py-1" />

      {showsWelcome ? <WelcomePanel actions={actions} relay={backend.relay} onDismiss={hideWelcome} /> : <div className="flex min-h-0 flex-1">
        <div className="response-area flex min-h-0 min-w-0 flex-1">
        <div className="response-split flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden">
          <section aria-label={APP_TEXT.requestSection} data-pane="request" className="flex min-h-[7.5rem] flex-1 flex-col">
            {view === VIEW_VARIABLES ? (
              <VariablesView tab={activeTab} onChange={changeFormValue} onReset={resetForm} onSend={actions.send} onOpenEditor={openFullEditor} onOpenVars={openVarsTab} />
            ) : <RequestTabs
              tabId={activeTab.id}
              activeRequest={activeRequest}
              bodyDrafts={activeTab.bodyDrafts}
              onUpdateRequest={updateShownRequest}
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
            receiving={activeTab.receiving}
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
            onExplain={isAiOn ? explain : null}
            onTrust={actions.storage?.confirmTrustAndSend}
            onRetry={actions.send}
            onCancel={actions.cancel}
          /></ErrorBoundary>}
        </div>
        </div>
        {besideTab && <BesideResponse tab={besideTab} onClose={() => setBesideTab('')} onExportCalls={actions.exportCalls} onReadKept={actions.readKeptResponse} />}
      </div>}
    </>
  )
}
