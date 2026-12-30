import { useMemo } from "react"
import { useShallow } from "zustand/react/shallow"
import { AlertTriangle, Play, Square } from "lucide-react"
import { Badge } from "../ui/badge"
import { Button } from "../ui/button"
import { MODELESS_WINDOWS } from "../../lib/shell/dialogWindows"
import { Dialog } from "../ui/dialog"
import { ToolDialogHeader } from "../tools/ToolDialogHeader"
import { NumberField } from "../ui/numberField"
import { Notice, Toolbar } from "../ui/panel"
import { Select } from "../ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger, TabCount } from "../ui/tabs"
import { DesktopOnly } from "../DesktopOnly"
import { LocalAddress } from "../mcp/LocalAddress"
import { MockBehaviorTab } from "./MockBehaviorTab"
import { MockLogTab } from "./MockLogTab"
import { MockRoutesTab } from "./MockRoutesTab"
import { MockRulesTab } from "./MockRulesTab"
import { ROOT_ID, buildCollectionTree, listFolders } from "../../lib/tree/collectionTree"
import { parseExamples } from "../../lib/request/examples"
import {
  ROUTE_CONFLICT,
  ROUTE_DISABLED,
  ROUTE_NO_EXAMPLE,
  ROUTE_SERVED,
  TAB_BEHAVIOR,
  TAB_LOG,
  TAB_ROUTES,
  TAB_RULES,
  toPort,
  useMockStore,
} from "../../lib/mock/mockServer"
import { MOCK_TEXT } from "../../lib/mock/mockText"

const PATH_SEPARATOR = " / "
const SUMMARY_SEPARATOR = " · "

const countIn = (routes, state) => routes.filter((route) => route.state === state).length

function describeRoutes(routes) {
  const served = countIn(routes, ROUTE_SERVED)
  const withoutExample = countIn(routes, ROUTE_NO_EXAMPLE)
  const conflicts = countIn(routes, ROUTE_CONFLICT)
  const off = countIn(routes, ROUTE_DISABLED)
  const skipped = routes.length - served - withoutExample - conflicts - off
  const summary = MOCK_TEXT.routeSummary
  return [
    summary.served(served),
    withoutExample > 0 && summary.noExample(withoutExample),
    conflicts > 0 && summary.conflicts(conflicts),
    off > 0 && summary.off(off),
    skipped > 0 && summary.skipped(skipped),
  ].filter(Boolean).join(SUMMARY_SEPARATOR)
}

function ServerControls({ mock, scopes, actions }) {
  const { isRunning, isStarting, config, folderId } = mock
  return (
    <Toolbar>
      <div className="w-44 shrink-0">
        <Select value={folderId} onChange={(event) => actions.setScope(event.target.value)} aria-label={MOCK_TEXT.scope}>
          <option value={ROOT_ID}>{MOCK_TEXT.allRequests}</option>
          {scopes.map(({ folder, path }) => (
            <option key={folder.id} value={folder.id}>{path.join(PATH_SEPARATOR)}</option>
          ))}
        </Select>
      </div>
      <label className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground" title={MOCK_TEXT.portTitle}>
        {MOCK_TEXT.port}
        <NumberField
          min={1}
          value={config.settings.port}
          placeholder={MOCK_TEXT.portAuto}
          disabled={isRunning}
          onCommit={(port) => actions.setSettings({ port: toPort(port) })}
          className="w-20"
        />
      </label>
      <div className="ms-auto">
        {isRunning ? (
          <Button variant="destructive" size="sm" onClick={actions.stop}>
            <Square />
            {MOCK_TEXT.stop}
          </Button>
        ) : (
          <Button size="sm" disabled={isStarting} onClick={actions.start}>
            <Play />
            {MOCK_TEXT.start}
          </Button>
        )}
      </div>
    </Toolbar>
  )
}

function ServerTabs({ mock }) {
  const logCount = useMockStore((state) => state.log.length)
  return (
    <div className="flex h-9 shrink-0 items-stretch border-b border-border px-3.5">
      <TabsList label={MOCK_TEXT.title}>
        <TabsTrigger value={TAB_ROUTES}>{MOCK_TEXT.tabs.routes}<TabCount>{mock.routes.length}</TabCount></TabsTrigger>
        <TabsTrigger value={TAB_RULES}>{MOCK_TEXT.tabs.rules}<TabCount>{mock.config.rules.length}</TabCount></TabsTrigger>
        <TabsTrigger value={TAB_BEHAVIOR}>{MOCK_TEXT.tabs.behavior}</TabsTrigger>
        <TabsTrigger value={TAB_LOG}>{MOCK_TEXT.tabs.log}<TabCount>{logCount}</TabCount></TabsTrigger>
      </TabsList>
    </div>
  )
}

const panelState = ({ tab, failure, config, routes, isRunning, isStarting, isLoadingSpec, folderId }) => (
  { tab, failure, config, routes, isRunning, isStarting, isLoadingSpec, folderId }
)

function ServerPanel({ folders, requests, actions }) {
  const mock = useMockStore(useShallow(panelState))
  const scopes = useMemo(() => listFolders(buildCollectionTree(folders, requests)), [folders, requests])
  const examplesOf = useMemo(
    () => new Map([...requests, ...mock.config.spec.sources].map((source) => [source.id, parseExamples(source.examples)])),
    [requests, mock.config.spec]
  )

  return (
    <Tabs value={mock.tab} onValueChange={actions.setTab} className="flex min-h-0 flex-1 flex-col">
      <ServerControls mock={mock} scopes={scopes} actions={actions} />
      {mock.failure && <Notice tone="destructive" icon={AlertTriangle} role="alert">{mock.failure}</Notice>}
      <ServerTabs mock={mock} />
      <TabsContent value={TAB_ROUTES} className="flex min-h-0 flex-1 flex-col">
        <MockRoutesTab mock={mock} examplesOf={examplesOf} actions={actions} />
      </TabsContent>
      <TabsContent value={TAB_RULES} className="flex min-h-0 flex-1 flex-col">
        <MockRulesTab rules={mock.config.rules} actions={actions} />
      </TabsContent>
      <TabsContent value={TAB_BEHAVIOR} className="flex min-h-0 flex-1 flex-col">
        <MockBehaviorTab settings={mock.config.settings} actions={actions} />
      </TabsContent>
      <TabsContent value={TAB_LOG} className="flex min-h-0 flex-1 flex-col">
        <MockLogTab onClear={actions.clearLog} />
      </TabsContent>
      <p role="status" className="shrink-0 border-t border-border px-4 py-2 text-xs text-muted-foreground">
        {describeRoutes(mock.routes)}
      </p>
    </Tabs>
  )
}

const MOCK_WINDOW = MODELESS_WINDOWS.mock

export function MockServerDialog({ folders, requests, actions }) {
  const isRunning = useMockStore((state) => state.isRunning)
  const address = useMockStore((state) => state.address)

  return (
    <Dialog label={MOCK_TEXT.title} size={actions.isAvailable ? "lg" : "sm"} floating={actions.isAvailable ? MOCK_WINDOW : undefined} onClose={actions.close}>
      <ToolDialogHeader featureId="mock" onClose={actions.close}>
        {isRunning && <Badge variant="success">{MOCK_TEXT.running}</Badge>}
        {isRunning && <LocalAddress address={address} />}
      </ToolDialogHeader>
      {actions.isAvailable ? (
        <ServerPanel folders={folders} requests={requests} actions={actions} />
      ) : (
        <DesktopOnly featureId="mock" />
      )}
    </Dialog>
  )
}
