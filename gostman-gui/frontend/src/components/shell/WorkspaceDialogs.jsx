import { Suspense, useCallback, useMemo, useSyncExternalStore } from "react"
import { DialogPending, DialogSuspense } from "../ui/dialog"
import { CodeEditor } from "./lazyCodeEditor"
import { useAppStore, useActiveTab, resolvedVariablesFor, selectResolvedVariables } from "../../store/appStore"
import { useAgentsStore } from "../../lib/agents/agentsSession"
import { useCaptureStore } from "../../lib/capture/captureSession"
import { useLoadTestStore } from "../../lib/run/loadTestSession"
import { useNegativeStore } from "../../lib/run/negativeSession"
import { useMonitorStore } from "../../lib/monitors/monitorSession"
import { useAiStore } from "../../lib/ai/session"
import { forgetSharedLink, pendingSharedLink, subscribeToSharedLink } from "../../lib/data/sharedLink"
import { currentOpenLink, dismissOpenLink, subscribeToOpenLink } from "../../lib/data/openLink"
import { exportableVariables, foldersWithoutSecrets, listWithoutSecrets, withoutSecretValues } from "../../lib/variables/variableScopes"
import { requestCatalog, withReferenceNames } from "../../lib/flows/catalog"
import { lazyDialog } from "../../lib/shell/lazyNamed"

const CodeSnippetDialog = lazyDialog(() => import("../request/CodeSnippetDialog"), "CodeSnippetDialog")
const ImportExportDialog = lazyDialog(() => import("../data/ImportExportDialog"), "ImportExportDialog")
const IncomingShareDialog = lazyDialog(() => import("../data/IncomingShareDialog"), "IncomingShareDialog")
const ScanDialog = lazyDialog(() => import("../tools/ScanDialog"), "ScanDialog")
const NegativeDialog = lazyDialog(() => import("../tools/NegativeDialog"), "NegativeDialog")
const OpenLinkDialog = lazyDialog(() => import("../data/OpenLinkDialog"), "OpenLinkDialog")
const OpenFileDialog = lazyDialog(() => import("../data/OpenFileDialog"), "OpenFileDialog")
const CookiesDialog = lazyDialog(() => import("../auth/CookiesDialog"), "CookiesDialog")
const NetworkDialog = lazyDialog(() => import("../auth/NetworkDialog"), "NetworkDialog")
const ExamplesDialog = lazyDialog(() => import("../request/ExamplesDialog"), "ExamplesDialog")
const MockServerDialog = lazyDialog(() => import("../mock/MockServerDialog"), "MockServerDialog")
const AgentsDialog = lazyDialog(() => import("../agents/AgentsDialog"), "AgentsDialog")
const CaptureDialog = lazyDialog(() => import("../capture/CaptureDialog"), "CaptureDialog")
const MonitorsDialog = lazyDialog(() => import("../tools/MonitorsDialog"), "MonitorsDialog")
const LoadTestDialog = lazyDialog(() => import("../tools/LoadTestDialog"), "LoadTestDialog")
const SpecViewer = lazyDialog(() => import("../specs/SpecViewer"), "SpecViewer")
const SpecDiffDialog = lazyDialog(() => import("../specs/SpecDiffDialog"), "SpecDiffDialog")
const SpecSyncDialog = lazyDialog(() => import("../specs/SpecSyncDialog"), "SpecSyncDialog")
const FolderSettings = lazyDialog(() => import("../variables/FolderSettings"), "FolderSettings")
const DependencyGraphDialog = lazyDialog(() => import("../tools/DependencyGraphDialog"), "DependencyGraphDialog")
const RunnerDialog = lazyDialog(() => import("../tools/RunnerDialog"), "RunnerDialog")
const AiDialog = lazyDialog(() => import("../ai/AiDialog"), "AiDialog")

const noLink = () => null

const store = () => useAppStore.getState()

const activeFirst = (environments, activeId) => [
  ...environments.filter((environment) => environment.id === activeId),
  ...environments.filter((environment) => environment.id !== activeId),
]

export function useIncomingLinks() {
  const sharedLink = useSyncExternalStore(subscribeToSharedLink, pendingSharedLink, noLink)
  const openLink = useSyncExternalStore(subscribeToOpenLink, currentOpenLink, noLink)
  return { sharedLink, openLink }
}

function ImportExportHost({ actions, goToRequest }) {
  const requests = useAppStore((s) => s.requests)
  const folders = useAppStore((s) => s.folders)
  const flows = useAppStore((s) => s.flows)
  const environments = useAppStore((s) => s.environments)
  const globalEnvironments = useAppStore((s) => s.globalEnvironments)
  const activeGlobalEnvironmentId = useAppStore((s) => s.activeGlobalEnvironmentId)
  const sharedVariables = useAppStore((s) => s.collectionVariables)
  const sharedVariablesMeta = useAppStore((s) => s.collectionVariablesMeta)
  const collectionSettings = useAppStore((s) => s.collectionSettings)
  const sharedOrder = useAppStore((s) => s.sharedOrder)
  const initialTab = useAppStore((s) => s.importDialogTab)
  const shareFolderId = useAppStore((s) => s.importDialogFolderId)
  const closeImportDialog = useAppStore((s) => s.closeImportDialog)
  const resolvedVariables = useAppStore(selectResolvedVariables)
  const variablesMap = useMemo(() => exportableVariables(resolvedVariables), [resolvedVariables])
  const variablesFor = useCallback((folderId) => exportableVariables(resolvedVariablesFor(useAppStore.getState(), folderId)), [])
  const shareableEnvironments = useMemo(() => withoutSecretValues(environments), [environments])
  const shareableGlobals = useMemo(
    () => withoutSecretValues(activeFirst(globalEnvironments, activeGlobalEnvironmentId)),
    [globalEnvironments, activeGlobalEnvironmentId]
  )
  const shareableFolders = useMemo(() => foldersWithoutSecrets(folders), [folders])
  const shareableVariables = useMemo(
    () => ({ variables: listWithoutSecrets(sharedVariables, sharedVariablesMeta), meta: sharedVariablesMeta }),
    [sharedVariables, sharedVariablesMeta]
  )
  const exportableFlows = useMemo(() => flows.map((flow) => withReferenceNames(flow, requestCatalog(requests, folders), flows)), [flows, requests, folders])
  return (
    <ImportExportDialog
      initialTab={initialTab}
      shareFolderId={shareFolderId}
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
  )
}

function ScanHost({ actions, goToRequest }) {
  const requests = useAppStore((s) => s.requests)
  const folders = useAppStore((s) => s.folders)
  const environments = useAppStore((s) => s.environments)
  const sharedVariables = useAppStore((s) => s.collectionVariables)
  const sharedVariablesMeta = useAppStore((s) => s.collectionVariablesMeta)
  const collectionSettings = useAppStore((s) => s.collectionSettings)
  const closeScanDialog = useAppStore((s) => s.closeScanDialog)
  const shareableFolders = useMemo(() => foldersWithoutSecrets(folders), [folders])
  const shareableEnvironments = useMemo(() => withoutSecretValues(environments), [environments])
  const variables = useMemo(() => listWithoutSecrets(sharedVariables, sharedVariablesMeta), [sharedVariables, sharedVariablesMeta])
  const collection = useMemo(
    () => ({ requests, folders: shareableFolders, environments: shareableEnvironments, variables, settings: collectionSettings }),
    [requests, shareableFolders, shareableEnvironments, variables, collectionSettings]
  )
  return <ScanDialog scan={actions.scan} collection={collection} onGoToRequest={goToRequest} onClose={closeScanDialog} />
}

function ExamplesHost({ actions }) {
  const { request } = useActiveTab()
  return <ExamplesDialog request={request} actions={actions.examples} EditorComponent={CodeEditor} />
}

function NetworkHost({ actions }) {
  const settings = useAppStore((s) => s.settings)
  const closeSettingsDialog = useAppStore((s) => s.closeSettingsDialog)
  return <NetworkDialog settings={settings} actions={actions} onClose={closeSettingsDialog} />
}

function CodeHost({ actions }) {
  const snippets = useAppStore((s) => s.codeSnippets)
  const sentSnippets = useAppStore((s) => s.sentCodeSnippets)
  const closeCodeDialog = useAppStore((s) => s.closeCodeDialog)
  if (!snippets) return null
  return <CodeSnippetDialog snippets={snippets} sentSnippets={sentSnippets} onSaveFile={actions.saveTextFile} onClose={closeCodeDialog} />
}

function SpecHost({ actions }) {
  const specDialog = useAppStore((s) => s.specDialog)
  const specLinks = useAppStore((s) => s.specLinks)
  const closeSpecDialog = useAppStore((s) => s.closeSpecDialog)
  return (
    <>
      {specDialog?.mode === "view" && <SpecViewer dialog={specDialog} actions={actions.openapi} onClose={closeSpecDialog} />}
      {specDialog?.mode === "diff" && <SpecDiffDialog dialog={specDialog} actions={actions.openapi} onClose={closeSpecDialog} />}
      {specDialog?.mode === "sync" && <SpecSyncDialog dialog={specDialog} link={specLinks[specDialog.folderId]} actions={actions.openapi} onClose={closeSpecDialog} />}
    </>
  )
}

function FolderSettingsHost({ backend, actions }) {
  const folderSettings = useAppStore((s) => s.folderSettings)
  const closeFolderSettings = useAppStore((s) => s.closeFolderSettings)
  if (!folderSettings) return null
  return <FolderSettings backend={backend} onTestProxy={actions.testProxy} git={actions.storage?.git} comments={actions.storage?.comments} scope={folderSettings} EditorComponent={CodeEditor} onClose={closeFolderSettings} />
}

function ToolWindows({ actions }) {
  const requests = useAppStore((s) => s.requests)
  const folders = useAppStore((s) => s.folders)
  const mockDialogOpen = useAppStore((s) => s.mockDialogOpen)
  const isRunnerOpen = useAppStore((s) => s.runner.isOpen)
  const runnerOpenings = useAppStore((s) => s.runner.openings)
  const captureDialogOpen = useCaptureStore((s) => s.isOpen)
  const agentsDialogOpen = useAgentsStore((s) => s.isOpen)
  const loadTestDialogOpen = useLoadTestStore((s) => s.isOpen)
  const negativeDialogOpen = useNegativeStore((s) => s.isOpen)
  const monitorsDialogOpen = useMonitorStore((s) => s.isOpen)
  return (
    <>
      {mockDialogOpen && <DialogSuspense><MockServerDialog folders={folders} requests={requests} actions={actions.mock} /></DialogSuspense>}
      {captureDialogOpen && <DialogSuspense><CaptureDialog folders={folders} requests={requests} onTrust={actions.storage?.confirmTrust} actions={actions.capture} /></DialogSuspense>}
      {agentsDialogOpen && <DialogSuspense><AgentsDialog requests={requests} actions={actions} /></DialogSuspense>}
      {loadTestDialogOpen && <DialogSuspense><LoadTestDialog actions={actions.loadTest} /></DialogSuspense>}
      {negativeDialogOpen && <DialogSuspense><NegativeDialog folders={folders} actions={actions.negative} /></DialogSuspense>}
      {monitorsDialogOpen && <DialogSuspense><MonitorsDialog actions={actions.monitors} /></DialogSuspense>}
      {isRunnerOpen && <DialogSuspense><RunnerDialog key={runnerOpenings} folders={folders} requests={requests} actions={actions} /></DialogSuspense>}
    </>
  )
}

function DependencyGraphHost({ actions }) {
  const requests = useAppStore((s) => s.requests)
  const folders = useAppStore((s) => s.folders)
  return <DependencyGraphDialog folders={folders} requests={requests} actions={actions} />
}

export function WorkspaceDialogs({ backend, actions }) {
  const { sharedLink, openLink } = useIncomingLinks()
  const codeDialogOpen = useAppStore((s) => s.codeDialogOpen)
  const importDialogOpen = useAppStore((s) => s.importDialogOpen)
  const cookiesDialogOpen = useAppStore((s) => s.cookiesDialogOpen)
  const scanDialogOpen = useAppStore((s) => s.scanDialogOpen)
  const settingsDialogOpen = useAppStore((s) => s.settingsDialogOpen)
  const examplesDialogOpen = useAppStore((s) => s.examplesDialogOpen)
  const hasSpecDialog = useAppStore((s) => s.specDialog !== null)
  const hasFolderSettings = useAppStore((s) => s.folderSettings !== null)
  const isDependencyGraphOpen = useAppStore((s) => s.dependencyGraph.isOpen)
  const closeCookiesDialog = useAppStore((s) => s.closeCookiesDialog)
  const aiDialog = useAiStore((s) => s.dialog !== null)

  const goToRequest = useCallback((requestId) => {
    store().closeScanDialog()
    store().closeImportDialog()
    actions.goToRequest(requestId)
  }, [actions])

  return (
    <>
      <Suspense fallback={<DialogPending />}>
        {codeDialogOpen && <CodeHost actions={actions} />}
        {importDialogOpen && <ImportExportHost actions={actions} goToRequest={goToRequest} />}
        {sharedLink && <IncomingShareDialog reference={sharedLink} onImport={actions.importShared} onClose={forgetSharedLink} />}
        {openLink?.file && (
          <OpenFileDialog key={openLink.serial} file={openLink.file} importer={actions.importer} onImport={actions.importShared} onClose={dismissOpenLink} />
        )}
        {openLink && !openLink.file && (
          <OpenLinkDialog link={openLink} fetchLink={backend.fetchLink} importer={actions.importer} onImport={actions.importShared} onClose={dismissOpenLink} />
        )}
        {cookiesDialogOpen && <CookiesDialog onClose={closeCookiesDialog} />}
        {scanDialogOpen && <ScanHost actions={actions} goToRequest={goToRequest} />}
        {settingsDialogOpen && <NetworkHost actions={actions} />}
        {examplesDialogOpen && <ExamplesHost actions={actions} />}
        {hasSpecDialog && <SpecHost actions={actions} />}
        {hasFolderSettings && <FolderSettingsHost backend={backend} actions={actions} />}
        {aiDialog && <AiDialog actions={actions.ai} />}
        {isDependencyGraphOpen && <DependencyGraphHost actions={actions} />}
      </Suspense>
      <ToolWindows actions={actions} />
    </>
  )
}
