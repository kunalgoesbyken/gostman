import { Suspense, memo, useCallback, useMemo, useState } from "react"
import { useShallow } from "zustand/react/shallow"
import { AlertTriangle, Download, FileDigit, GitCompare, FileText, Info, List, Play, Radio, Square, X } from "lucide-react"
import { Badge } from "../ui/badge"
import { Button, IconButton } from "../ui/button"
import { Checkbox } from "../ui/checkbox"
import { DataTable } from "../ui/dataTable"
import { MODELESS_WINDOWS } from "../../lib/shell/dialogWindows"
import { Dialog } from "../ui/dialog"
import { ToolDialogHeader } from "../tools/ToolDialogHeader"
import { EmptyState } from "../ui/emptyState"
import { FeatureEmpty } from "../features/FeatureEmpty"
import { InfoTip } from "../ui/infoTip"
import { Input } from "../ui/input"
import { Notice, STACKED_TOOLBAR, SectionLabel, Toolbar } from "../ui/panel"
import { SegmentedControl } from "../ui/segmented"
import { Select } from "../ui/select"
import { TabCount } from "../ui/tabs"
import { VirtualList } from "../ui/VirtualList"
import { DesktopOnly } from "../DesktopOnly"
import { CaptureHeldTab } from "./CaptureHeldTab"
import { CaptureRulesTab } from "./CaptureRulesTab"
import { LocalAddress } from "../mcp/LocalAddress"
import { MethodTag } from "../request/MethodTag"
import { isSavable, suggestedFolderName } from "../../lib/capture/captureConversion"
import { NEW_FOLDER, VIEW_CALLS, VIEW_HELD, VIEW_RULES, useCaptureStore } from "../../lib/capture/captureSession"
import { CAPTURE_TEXT } from "../../lib/capture/captureText"
import { ROOT_ID, buildCollectionTree, listFolders } from "../../lib/tree/collectionTree"
import { formatBytes } from "../../lib/byteSize"
import { formatTime } from "../../lib/i18n/format"
import { parseJsonBody, statusVariant } from "../../lib/response/response"
import { RESPONSE_TEXT } from "../../lib/response/responseText"
import { TREE_TEXT } from "../../lib/tree/treeText"
import { cn } from "../../lib/utils"
import { lazyNamed } from "../../lib/shell/lazyNamed"
import { SELECTED } from "../ui/interactive"

const ResponseCompareDialog = lazyNamed(() => import("../response/ResponseCompareDialog"), "ResponseCompareDialog")

const PATH_SEPARATOR = " / "
const ENCODING_BASE64 = "base64"
const ROW_HEIGHT_PX = 28
const COLUMNS = "grid min-w-0 flex-1 grid-cols-[4.5rem_3.5rem_minmax(0,1fr)_2.75rem_4.5rem_4.5rem] items-center gap-2"
const CELL = "truncate font-mono text-xs"
const SIDE_REQUEST = "request"
const SIDE_RESPONSE = "response"
const PART_HEADERS = "headers"
const PART_BODY = "body"

const CLOCK_OPTIONS = { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" }

const sides = () => [
  { value: SIDE_REQUEST, label: CAPTURE_TEXT.sides.request },
  { value: SIDE_RESPONSE, label: CAPTURE_TEXT.sides.response },
]

const headerColumns = () => [
  { header: RESPONSE_TEXT.columns.name, key: "key", width: "w-1/3", cellClassName: "text-foreground" },
  { header: RESPONSE_TEXT.columns.value, key: "value" },
]

const titleOf = (exchange) => `${exchange.method} ${exchange.path}`

const matches = (needle) => (exchange) => `${titleOf(exchange)} ${exchange.status}`.toLowerCase().includes(needle)

function readable(body) {
  const parsed = parseJsonBody(body)
  return parsed === null ? body : JSON.stringify(parsed, null, 2)
}

function CaptureControls({ capture, actions }) {
  const { isRunning, isStarting, upstream, port } = capture
  return (
    <Toolbar>
      <Input
        value={upstream}
        placeholder={CAPTURE_TEXT.upstreamPlaceholder}
        aria-label={CAPTURE_TEXT.upstreamLabel}
        spellCheck={false}
        disabled={isRunning}
        onChange={(event) => actions.setUpstream(event.target.value)}
        dir="ltr"
        className="font-mono"
      />
      <Input
        type="number"
        min={1}
        value={port || ""}
        placeholder={CAPTURE_TEXT.port}
        aria-label={CAPTURE_TEXT.port}
        title={CAPTURE_TEXT.portTitle}
        disabled={isRunning}
        onChange={(event) => actions.setPort(event.target.value)}
        className="w-20 shrink-0 font-mono"
      />
      {isRunning ? (
        <Button variant="destructive" size="sm" onClick={actions.stop}>
          <Square />
          {CAPTURE_TEXT.stop}
        </Button>
      ) : (
        <Button size="sm" disabled={isStarting || upstream.trim() === ""} onClick={actions.start}>
          <Play />
          {CAPTURE_TEXT.start}
        </Button>
      )}
    </Toolbar>
  )
}

function StatusBadge({ exchange }) {
  return (
    <Badge
      variant={exchange.error ? "serverError" : statusVariant({ statusCode: exchange.status })}
      title={exchange.error || undefined}
      className="justify-self-start font-mono"
    >
      {exchange.status || CAPTURE_TEXT.failed}
    </Badge>
  )
}

const ExchangeRow = memo(function ExchangeRow({ exchange, isChecked, isCurrent, onToggle, onInspect }) {
  return (
    <div className={cn("flex h-7 items-center gap-2 border-b border-border px-4", isCurrent && SELECTED)}>
      <Checkbox className="justify-start" label={CAPTURE_TEXT.selectExchange(titleOf(exchange))} checked={isChecked} onChange={() => onToggle(exchange.id)} />
      <button type="button" aria-current={isCurrent} onClick={() => onInspect(exchange.id)} className={cn(COLUMNS, "h-full text-start")}>
        <span className={`${CELL} text-muted-foreground`}>{formatTime(exchange.time, CLOCK_OPTIONS)}</span>
        <MethodTag method={exchange.method} />
        <span title={exchange.path} className={`${CELL} text-foreground`}>{exchange.path}</span>
        <StatusBadge exchange={exchange} />
        <span className={`${CELL} text-end text-muted-foreground`}>{CAPTURE_TEXT.duration(exchange.durationMs)}</span>
        <span className={`${CELL} text-end text-muted-foreground`}>{formatBytes(exchange.response.size)}</span>
      </button>
    </div>
  )
})

function ListHeader({ isAllChecked, onToggleAll }) {
  return (
    <div className="flex h-8 shrink-0 items-center gap-2 border-b border-border px-4">
      <Checkbox className="justify-start" label={CAPTURE_TEXT.selectAll} checked={isAllChecked} onChange={onToggleAll} />
      <div className={COLUMNS}>
        <SectionLabel title={CAPTURE_TEXT.columns.time} className="truncate">{CAPTURE_TEXT.columns.time}</SectionLabel>
        <SectionLabel title={CAPTURE_TEXT.columns.method} className="truncate">{CAPTURE_TEXT.columns.method}</SectionLabel>
        <SectionLabel title={CAPTURE_TEXT.columns.path} className="truncate">{CAPTURE_TEXT.columns.path}</SectionLabel>
        <SectionLabel title={CAPTURE_TEXT.columns.status} className="truncate">{CAPTURE_TEXT.columns.status}</SectionLabel>
        <SectionLabel title={CAPTURE_TEXT.columns.duration} className="truncate text-end">{CAPTURE_TEXT.columns.duration}</SectionLabel>
        <SectionLabel title={CAPTURE_TEXT.columns.size} className="truncate text-end">{CAPTURE_TEXT.columns.size}</SectionLabel>
      </div>
    </div>
  )
}

function Destination({ value, onChange, folders, requests, suggestedName }) {
  const existing = folders.find((folder) => !folder.parentId && folder.name === suggestedName)
  const others = useMemo(
    () => listFolders(buildCollectionTree(folders, requests)).filter(({ folder }) => folder.id !== existing?.id),
    [folders, requests, existing]
  )
  return (
    <div className="w-48 shrink-0">
      <Select value={value} onChange={(event) => onChange(event.target.value)} aria-label={CAPTURE_TEXT.destinationLabel}>
        <option value={NEW_FOLDER}>{existing ? suggestedName : CAPTURE_TEXT.newFolder(suggestedName)}</option>
        <option value={ROOT_ID}>{TREE_TEXT.topLevel}</option>
        {others.map(({ folder, path }) => (
          <option key={folder.id} value={folder.id}>{path.join(PATH_SEPARATOR)}</option>
        ))}
      </Select>
    </div>
  )
}

function MessageBody({ message }) {
  if (!message.body) return <EmptyState icon={FileText} title={CAPTURE_TEXT.noBody} />
  if (message.bodyEncoding === ENCODING_BASE64) {
    return <EmptyState icon={FileDigit} title={CAPTURE_TEXT.binaryBody(formatBytes(message.size))} description={message.contentType} />
  }
  return <pre dir="ltr" className="whitespace-pre-wrap p-4 font-mono text-xs text-foreground [overflow-wrap:anywhere]">{readable(message.body)}</pre>
}

function MessageHeaders({ headers }) {
  if (headers.length === 0) return <EmptyState icon={List} title={RESPONSE_TEXT.noHeadersTitle} />
  return <DataTable columns={headerColumns()} rows={headers} />
}

function ExchangeDetail({ exchange, actions }) {
  const [side, setSide] = useState(SIDE_RESPONSE)
  const [part, setPart] = useState(PART_BODY)
  const message = exchange[side]
  const parts = [
    { value: PART_BODY, label: CAPTURE_TEXT.body },
    { value: PART_HEADERS, label: CAPTURE_TEXT.headersCount(message.headers.length) },
  ]

  return (
    <section aria-label={CAPTURE_TEXT.selectedExchange} className="flex h-64 shrink-0 flex-col border-t border-border">
      <Toolbar className={STACKED_TOOLBAR}>
        <SegmentedControl label={CAPTURE_TEXT.message} options={sides()} value={side} onChange={setSide} />
        <SegmentedControl label={CAPTURE_TEXT.messageSection} options={parts} value={part} onChange={setPart} />
        <span title={exchange.url} className={`${CELL} min-w-0 flex-1 text-end text-muted-foreground`}>{exchange.url}</span>
        <Button variant="outline" size="sm" disabled={!isSavable(exchange)} onClick={() => actions.openAsRequest(exchange)}>
          {CAPTURE_TEXT.saveAsRequest}
        </Button>
        <Button variant="outline" size="sm" title={CAPTURE_TEXT.makeMockRuleTitle} disabled={!isSavable(exchange)} onClick={() => actions.makeMockRule(exchange)}>
          {CAPTURE_TEXT.makeMockRule}
        </Button>
        <Button variant="outline" size="sm" title={CAPTURE_TEXT.answerWithTitle} disabled={!isSavable(exchange)} onClick={() => actions.answerWith(exchange)}>
          {CAPTURE_TEXT.answerWith}
        </Button>
        <IconButton label={CAPTURE_TEXT.closeDetails} icon={X} onClick={actions.closeDetail} />
      </Toolbar>
      {exchange.rules?.length > 0 && <Notice icon={Info}>{CAPTURE_TEXT.firedRules({ names: exchange.rules.join(", ") })}</Notice>}
      {exchange.breakpoint && <Notice icon={Info}>{CAPTURE_TEXT.breakpointNote({ outcome: exchange.breakpoint })}</Notice>}
      {exchange.error && <Notice tone="destructive" icon={AlertTriangle}>{exchange.error}</Notice>}
      {exchange.upgraded && <Notice icon={Info}>{CAPTURE_TEXT.upgraded}</Notice>}
      {exchange.interrupted && <Notice tone="warning" icon={AlertTriangle}>{CAPTURE_TEXT.interrupted}</Notice>}
      {message.truncated && <Notice tone="warning" icon={AlertTriangle}>{CAPTURE_TEXT.truncated}</Notice>}
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        {part === PART_BODY ? <MessageBody message={message} /> : <MessageHeaders headers={message.headers} />}
      </div>
    </section>
  )
}

const callsState = ({ log, detail, isRunning, address }) => ({ log, detail, isRunning, address })

const panelState = ({ view, config, held, comparison, failure, isRunning, isStarting, upstream, port }) => (
  { view, config, held, comparison, failure, isRunning, isStarting, upstream, port }
)

function CallsView({ folders, requests, actions }) {
  const { log, detail, isRunning, address } = useCaptureStore(useShallow(callsState))
  const [query, setQuery] = useState("")
  const [checked, setChecked] = useState(() => new Set())
  const [target, setTarget] = useState(NEW_FOLDER)

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return needle ? log.filter(matches(needle)) : log
  }, [log, query])
  const selected = useMemo(() => log.filter((exchange) => checked.has(exchange.id)), [log, checked])
  const isAllChecked = shown.length > 0 && shown.every((exchange) => checked.has(exchange.id))

  const toggle = useCallback((id) => setChecked((current) => {
    const next = new Set(current)
    if (!next.delete(id)) next.add(id)
    return next
  }), [])
  const toggleAll = () => setChecked(isAllChecked ? new Set() : new Set(shown.map((exchange) => exchange.id)))
  const clear = () => {
    setChecked(new Set())
    actions.clear()
  }

  return (
    <>
      <Toolbar className="h-auto min-h-10 flex-wrap py-1.5">
        <SectionLabel>{CAPTURE_TEXT.exchanges}</SectionLabel>
        <TabCount>{shown.length}</TabCount>
        <Input
          type="search"
          className="min-w-48 flex-1"
          value={query}
          placeholder={CAPTURE_TEXT.filterPlaceholder}
          aria-label={CAPTURE_TEXT.filterLabel}
          spellCheck={false}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Destination
          value={target}
          onChange={setTarget}
          folders={folders}
          requests={requests}
          suggestedName={suggestedFolderName(selected.length > 0 ? selected : log)}
        />
        <Button variant="outline" size="sm" disabled={selected.length === 0} onClick={() => actions.saveToFolder(selected.map((exchange) => exchange.id), target)}>
          {CAPTURE_TEXT.saveSelected}
        </Button>
        <IconButton label={CAPTURE_TEXT.compare} title={CAPTURE_TEXT.compareTitle} icon={GitCompare} disabled={selected.length !== 2} onClick={() => actions.compare(selected.map((exchange) => exchange.id))} />
        <IconButton label={CAPTURE_TEXT.exportHar} title={CAPTURE_TEXT.exportHarTitle} icon={Download} disabled={shown.length === 0} onClick={() => actions.exportHar((selected.length > 0 ? selected : shown).map((exchange) => exchange.id))} />
        <Button variant="ghost" size="sm" disabled={log.length === 0} onClick={clear}>{CAPTURE_TEXT.clear}</Button>
      </Toolbar>
      {log.length === 0 ? (
        <div className="min-h-0 flex-1">
          <FeatureEmpty
            surface="capture"
            icon={Radio}
            title={CAPTURE_TEXT.emptyTitle}
            description={isRunning ? CAPTURE_TEXT.listening(address) : CAPTURE_TEXT.idleHint}
          />
        </div>
      ) : (
        <>
          <ListHeader isAllChecked={isAllChecked} onToggleAll={toggleAll} />
          <VirtualList
            aria-label={CAPTURE_TEXT.listLabel}
            items={shown}
            rowHeight={ROW_HEIGHT_PX}
            className="min-h-0 flex-1"
            renderRow={(exchange) => (
              <ExchangeRow
                key={exchange.id}
                exchange={exchange}
                isChecked={checked.has(exchange.id)}
                isCurrent={exchange.id === detail?.id}
                onToggle={toggle}
                onInspect={actions.inspect}
              />
            )}
          />
        </>
      )}
      {detail && <ExchangeDetail key={detail.id} exchange={detail} actions={actions} />}
    </>
  )
}

function CapturePanel({ folders, requests, onTrust, actions }) {
  const capture = useCaptureStore(useShallow(panelState))
  const { view, config, held, comparison, failure } = capture
  const views = [
    { value: VIEW_CALLS, label: CAPTURE_TEXT.views.calls },
    { value: VIEW_RULES, label: `${CAPTURE_TEXT.views.rules} (${config.rules.length})` },
    { value: VIEW_HELD, label: `${CAPTURE_TEXT.views.held} (${held.length})` },
  ]
  return (
    <>
      <CaptureControls capture={capture} actions={actions} />
      {failure && <Notice tone="destructive" icon={AlertTriangle} role="alert">{failure}</Notice>}
      <Toolbar>
        <SegmentedControl label={CAPTURE_TEXT.viewLabel} options={views} value={view} onChange={actions.setView} />
        <InfoTip text={CAPTURE_TEXT.limitation} />
      </Toolbar>
      {view === VIEW_CALLS && <CallsView folders={folders} requests={requests} actions={actions} />}
      {view === VIEW_RULES && <CaptureRulesTab config={config} onTrust={onTrust} actions={actions} />}
      {view === VIEW_HELD && <CaptureHeldTab held={held} actions={actions} />}
      {comparison && (
        <Suspense fallback={null}>
          <ResponseCompareDialog earlier={comparison.earlier} latest={comparison.latest} onClose={actions.closeComparison} />
        </Suspense>
      )}
    </>
  )
}

const CAPTURE_WINDOW = MODELESS_WINDOWS.capture

export function CaptureDialog({ folders, requests, onTrust, actions }) {
  const isRunning = useCaptureStore((state) => state.isRunning)
  const address = useCaptureStore((state) => state.address)

  return (
    <Dialog label={CAPTURE_TEXT.title} size={actions.isAvailable ? "lg" : "sm"} className={actions.isAvailable ? "h-[40rem] max-w-4xl" : undefined} floating={actions.isAvailable ? CAPTURE_WINDOW : undefined} onClose={actions.close}>
      <ToolDialogHeader featureId="capture" onClose={actions.close}>
        {isRunning && <Badge variant="success">{CAPTURE_TEXT.running}</Badge>}
        {isRunning && <LocalAddress address={address} />}
      </ToolDialogHeader>
      {actions.isAvailable ? (
        <CapturePanel folders={folders} requests={requests} onTrust={onTrust} actions={actions} />
      ) : (
        <DesktopOnly featureId="capture" />
      )}
    </Dialog>
  )
}
