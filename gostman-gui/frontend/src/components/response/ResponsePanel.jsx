import { Suspense, memo, useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { JsonView, darkStyles } from 'react-json-view-lite'
import 'react-json-view-lite/dist/index.css'
import {
  AlertTriangle, BarChart3, BookmarkPlus, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChevronsDownUp, ChevronsUpDown, Cookie, Copy, Download, FileDigit, FileText, FileWarning, FileX, History, List, ListPlus,
  Maximize2, MessageCircleQuestion, Minimize2, Pin, Scissors, Search, ShieldCheck,
} from "lucide-react"
import { ConsolePanel } from "./ConsolePanel"
import { AiButton } from "../ai/AiButton"
import { FilterBar, SearchBar } from "./ResponseSearchBar"
import { BinaryViews } from "./BinaryViews"
import { TextBody } from "../request/TextBody"
import { ViewAs } from "./ViewAs"
import { BINARY_DONE, useBinaryBody } from "../../hooks/useBinaryBody"
import { FORMAT_NAMES, formatForContentType, isFormat } from "../../lib/binary/formats"
import { useResponseJump } from "../../hooks/useResponseJump"
import { useEarlierResponses } from "../../hooks/useEarlierResponses"
import { useDebouncedValue } from "../../hooks/useDebouncedValue"
import { FORMAT_DONE, FORMAT_FAILED, FORMAT_WORKING, useOffThreadFilter, useOffThreadFormat } from "../../hooks/useOffThreadJson"
import { MAX_MATCHES, findMatches, stepIndex } from "../../lib/response/responseSearch"
import { Badge } from "../ui/badge"
import { ContextMenu } from "../ui/ContextMenu"
import { Button, IconButton } from "../ui/button"
import { formatNumber } from "../../lib/i18n/format"
import { DataTable } from "../ui/dataTable"
import { EmptyState } from "../ui/emptyState"
import { FeatureEmpty } from "../features/FeatureEmpty"
import { Notice, SectionLabel, Toolbar } from "../ui/panel"
import { ProtocolBody } from "../request/ProtocolBody"
import { SegmentedControl } from "../ui/segmented"
import { Select } from "../ui/select"
import { OverflowTabsList, TabCount, Tabs } from "../ui/tabs"
import { SkeletonLines } from "../ui/skeleton"
import { TestResults, countPassed, hasTestOutput } from "./TestResults"
import { VisualizeTab } from "./VisualizeTab"
import { UnresolvedNotice } from "../variables/UnresolvedNotice"
import { useClipboardCopy } from "../../hooks/useClipboardCopy"
import { asSentence, lookup } from "../../lib/dataUtils"
import { RELAY_ERROR, TIMEOUT_ERROR, UNAVAILABLE_ERROR, errorBodyOf, errorHint, isBlocked, isCappedTimeout, unavailableBody } from "../../lib/response/responseError"
import { maxAttachmentBytes } from "../../lib/request/attachments"
import { useUsesHostedRelay } from "../../lib/storage/relay"
import { BlockedActions, DesktopAppLink, RelayActions, SettingsAction } from "./ErrorActions"
import { formatBytes } from "../../lib/byteSize"
import { isFailedResponse } from "../../lib/ai/tasks"
import { shortcutLabel } from "../../lib/shell/platform"
import { AI_TEXT } from "../../lib/ai/aiText"
import { RESPONSE_CHECKS_TEXT } from "../../lib/request/checksText"
import { callsOf } from "../../lib/response/callHistory"
import { TAB_BODY, TAB_CALLS } from "../../lib/response/responseTabs"
import { canSaveAsExample } from "../../lib/request/examples"
import { formatXml } from "../../lib/request/soap"
import { deepestLevel, trimmedTree } from "../../lib/json/jsonTree"
import { DEPTH_SETTINGS, depthLabel, depthOfSetting, requestDepth, responseDefaultDepth, settingOfDepth } from "../../lib/json/jsonDepth"
import { adoptSetting, chooseDepth, collapseTarget, expandAll, hasUnopenedNodes, isExpandedIn, noteToggle, opensBeyondLevel, setFilterPath, useTreeEpoch, useTreeView } from "../../lib/json/jsonTreeView"
import { AUTO_DECODE_BYTES } from "../../lib/binary/limits"
import { LARGE_BODY_CHARS } from "../../lib/response/largeText"
import { PREVIEW_TEXT, RESPONSE_TEXT } from "../../lib/response/responseText"
import { previewDocument } from "../../lib/response/visualizeFrame"
import { breakdownTitle } from "../../lib/response/timeline"
import { SimulationMarker } from "../conditions/SimulationMarker"
import { ProxyMarker } from "../proxy/ProxySummary"
import { canProposeChecks } from "../../lib/response/responseChecks"
import { formatTime, sourceText } from "../../lib/response/responseHistory"
import { sentViewOf } from "../../lib/response/sentView"
import { historyCallOf } from "../../lib/response/keptResponses"
import { durationText, sizeText } from "../../lib/response/callDisplay"
import { CallStatus } from "./CallStatus"
import { cn } from "../../lib/utils"
import { WORKSPACE_TEXT } from "../../lib/storage/workspaceText"
import { historyIdentityOf } from "../../lib/tree/historyIdentity"
import { selectTabHistoryEntry, useAppStore } from "../../store/appStore"
import {
  BLOCK_AXIS, clamp, DEFAULT_RESPONSE_SHARE, INLINE_AXIS, MIN_RESPONSE_HEIGHT_PX, rememberResponseShare, rememberedResponseShare,
} from "../../lib/shell/layout"
import { isRtl } from "../../hooks/direction"
import {
  BODY_KINDS, ERROR_TITLES, RESTRICTED_ERROR, TEXT_KINDS, bodyBytes, bodyKind, dataUrl, isScriptableImage, looksLikeJson, mimeType, parseJsonBody, statusVariant, textBody,
} from "../../lib/response/response"
import { lazyNamed } from '../../lib/shell/lazyNamed'
import { LINK_BUTTON } from "../ui/interactive"

const TAB_HEADERS = 'headers'
const TAB_COOKIES = 'cookies'
const TAB_TESTS = 'tests'
const TAB_CONSOLE = 'console'
const TAB_VISUALIZE = 'visualize'
const TAB_TIMELINE = 'timeline'
const TAB_REQUEST = 'request'
const NO_VALUE = '—'
const CALLS_BADGE_MAX = 99
const SEARCH_DEBOUNCE_MS = 200

const NO_HISTORY = []
const MENU_GAP_PX = 4
const TOOLBAR_ROW = 'h-[calc(2.5rem-1px)]'
const TIMING_VISIBILITY = 'max-md:hidden [html[data-response-layout=right]_&]:max-2xl:hidden'

const ResponseCompareDialog = lazyNamed(() => import("./ResponseCompareDialog"), 'ResponseCompareDialog')
const AddChecksDialog = lazyNamed(() => import("../request/AddChecksDialog"), 'AddChecksDialog')
const CallsExplorer = lazyNamed(() => import("./CallsExplorer"), 'CallsExplorer')
const SentRequestTab = lazyNamed(() => import("./SentRequestTab"), 'SentRequestTab')
const TimelineTab = lazyNamed(() => import("./TimelineTab"), 'TimelineTab')

const HISTORY_TEXT = RESPONSE_TEXT.history

const MEDIA_KINDS = [BODY_KINDS.IMAGE, BODY_KINDS.PDF, BODY_KINDS.AUDIO, BODY_KINDS.VIDEO]

const JSON_STYLE = {
  ...darkStyles,
  container: 'font-mono text-xs leading-relaxed whitespace-pre-wrap',
  label: 'me-1.5 text-syntax-key',
  clickableLabel: 'me-1.5 cursor-pointer text-syntax-key',
  stringValue: 'text-syntax-string',
  numberValue: 'text-syntax-number',
  booleanValue: 'text-syntax-boolean',
  nullValue: 'text-syntax-null',
  undefinedValue: 'text-syntax-null',
  otherValue: 'text-foreground',
  collapseIcon: `${darkStyles.collapseIcon} !text-foreground`,
  expandIcon: `${darkStyles.expandIcon} !text-foreground`,
  collapsedContent: `${darkStyles.collapsedContent} !text-foreground`,
  punctuation: `${darkStyles.punctuation} !font-normal !text-muted-foreground`,
}

const flagText = (isSet) => (isSet ? RESPONSE_TEXT.yes : NO_VALUE)

const testTone = (tests) => (tests.error || countPassed(tests.results) < tests.results.length ? 'destructive' : 'success')

const COLUMN_TEXT = RESPONSE_TEXT.columns

const headerColumns = () => [
  { header: COLUMN_TEXT.name, key: 'key', width: 'w-1/3', cellClassName: 'text-foreground' },
  { header: COLUMN_TEXT.value, key: 'value' },
]

const cookieColumns = () => [
  { header: COLUMN_TEXT.name, key: 'name', cellClassName: 'text-foreground' },
  { header: COLUMN_TEXT.value, text: (cookie) => cookie.value || NO_VALUE },
  { header: COLUMN_TEXT.domain, text: (cookie) => cookie.domain || NO_VALUE },
  { header: COLUMN_TEXT.path, width: 'w-24', text: (cookie) => cookie.path || '/' },
  { header: COLUMN_TEXT.expires, text: (cookie) => cookie.expires || RESPONSE_TEXT.sessionCookie },
  { header: COLUMN_TEXT.secure, width: 'w-20', text: (cookie) => flagText(cookie.secure) },
  { header: COLUMN_TEXT.httpOnly, width: 'w-24', text: (cookie) => flagText(cookie.httpOnly) },
]

function binaryViews(response) {
  const named = formatForContentType(response.contentType)
  const preferred = response.size <= AUTO_DECODE_BYTES ? named : null
  const others = FORMAT_NAMES.filter((name) => name !== preferred)
  return preferred ? [preferred, 'info', 'hex', ...others] : ['info', 'hex', ...others]
}

function textViews(kind, isText, isPretty) {
  if (isPretty) return ['pretty', 'raw']
  if (kind === BODY_KINDS.HTML) return ['raw', 'preview']
  if (TEXT_KINDS.includes(kind)) return ['raw']
  if (!MEDIA_KINDS.includes(kind)) return []
  return isText ? ['preview', 'raw'] : ['preview']
}

function viewsFor(kind, isText, isPretty, response) {
  if (kind === BODY_KINDS.EMPTY) return []
  if (kind === BODY_KINDS.UNDECODABLE) return ['info', 'raw', 'hex']
  if (kind === BODY_KINDS.BINARY) return binaryViews(response)
  return [...textViews(kind, isText, isPretty), 'hex']
}

const isTextView = (view) => view === 'pretty' || view === 'raw' || isFormat(view)

function useObjectUrl(response) {
  const [url, setUrl] = useState(null)

  useEffect(() => {
    if (isScriptableImage(response)) {
      setUrl(dataUrl(response))
      return undefined
    }
    const objectUrl = URL.createObjectURL(new Blob([bodyBytes(response)], { type: mimeType(response) }))
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [response])

  return url
}

function CopyButton({ text }) {
  const { copied, copy } = useClipboardCopy(text)
  return <IconButton label={copied ? RESPONSE_TEXT.copied : RESPONSE_TEXT.copyBody} icon={copied ? Check : Copy} onClick={copy} />
}

function BinaryBody({ response, onSave }) {
  return (
    <EmptyState
      icon={FileDigit}
      title={RESPONSE_TEXT.binaryTitle(formatBytes(response.size))}
      description={RESPONSE_TEXT.binaryDescription(mimeType(response))}
      action={onSave && <Button size="sm" variant="outline" onClick={onSave}><Download />{RESPONSE_TEXT.saveToFile}</Button>}
    />
  )
}

function UndecodableBody({ onChooseView }) {
  return (
    <EmptyState
      icon={FileWarning}
      title={RESPONSE_TEXT.undecodableTitle}
      description={RESPONSE_TEXT.undecodableDescription}
      action={(
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => onChooseView('raw')}>{RESPONSE_TEXT.views.raw}</Button>
          <Button size="sm" variant="outline" onClick={() => onChooseView('hex')}>{RESPONSE_TEXT.views.hex}</Button>
        </div>
      )}
    />
  )
}

function LargeBodyNotice({ size, canFormat, formatted, onFormat }) {
  const isWorking = formatted.status === FORMAT_WORKING
  return (
    <Notice tone={formatted.status === FORMAT_FAILED ? 'warning' : undefined} icon={FileText}>
      {formatted.error || RESPONSE_TEXT.largeBody(size)}{' '}
      {canFormat && (
        <button type="button" className={LINK_BUTTON} disabled={isWorking} onClick={onFormat}>
          {isWorking ? RESPONSE_TEXT.formatting : RESPONSE_TEXT.formatAnyway}
        </button>
      )}
    </Notice>
  )
}

function MediaElement({ kind, url, onError }) {
  if (kind === BODY_KINDS.IMAGE) {
    return <img src={url} alt={RESPONSE_TEXT.bodyLabel} onError={onError} className="max-h-full max-w-full rounded border border-border object-contain" />
  }
  if (kind === BODY_KINDS.AUDIO) {
    return <audio src={url} controls onError={onError} className="w-full max-w-xl" />
  }
  if (kind === BODY_KINDS.VIDEO) {
    return <video src={url} controls onError={onError} className="max-h-full max-w-full rounded" />
  }
  return <embed src={url} type="application/pdf" className="h-full w-full" />
}

function MediaPreview({ response, kind }) {
  const url = useObjectUrl(response)
  const [failed, setFailed] = useState(false)
  const handleError = useCallback(() => setFailed(true), [])

  if (failed) return <BinaryBody response={response} />
  if (!url) return null

  return (
    <div className={kind === BODY_KINDS.PDF ? "h-full" : "flex h-full items-center justify-center p-3"}>
      <MediaElement kind={kind} url={url} onError={handleError} />
    </div>
  )
}

function PrettyBody({ json, formatted, filtered, highlight, epoch }) {
  if (formatted !== null) return <TextBody text={filtered ? filtered.text : formatted} highlight={highlight} />
  const data = filtered ? filtered.value : json
  if (highlight) return <TextBody text={JSON.stringify(data, null, 2)} highlight={highlight} />
  if (data === null || typeof data !== 'object' || !epoch) return <TextBody text={JSON.stringify(data, null, 2)} />
  return <JsonTree data={data} epoch={epoch} />
}

function TreeControls({ depth, isRemembered, isOpenedBeyond, canExpandMore, collapseTo, onChoose, onExpandAll, onRemember }) {
  const current = settingOfDepth(depth)
  return (
    <div className="ms-auto flex items-center gap-1">
      <IconButton
        label={isOpenedBeyond ? RESPONSE_TEXT.tree.collapseTo(collapseTo) : RESPONSE_TEXT.tree.expandAll}
        icon={isOpenedBeyond ? ChevronsDownUp : ChevronsUpDown}
        disabled={!isOpenedBeyond && !canExpandMore}
        onClick={isOpenedBeyond ? () => onChoose(collapseTo) : onExpandAll}
      />
      <Select aria-label={RESPONSE_TEXT.tree.depth} value={current} notifyReselect onChange={(event) => onChoose(depthOfSetting(event.target.value))} className="w-28">
        {DEPTH_SETTINGS.map((setting) => <option key={setting} value={setting}>{depthLabel(setting)}</option>)}
      </Select>
      {onRemember && (
        <IconButton
          label={isRemembered ? RESPONSE_TEXT.tree.remembered : RESPONSE_TEXT.tree.remember}
          icon={Pin}
          disabled={isRemembered}
          onClick={onRemember}
        />
      )}
    </div>
  )
}

const JsonTree = memo(function JsonTree({ data, epoch }) {
  const { value, omitted, paths } = trimmedTree(data)
  const shouldExpandNode = useCallback((level, node) => isExpandedIn(epoch, paths.get(node), level), [epoch, paths])
  const beforeExpandChange = useCallback(({ level, value: node, newExpandValue }) => {
    noteToggle(epoch, paths.get(node), level, newExpandValue)
    return true
  }, [epoch, paths])
  return (
    <>
      {omitted > 0 && (
        <Notice tone="warning" icon={Scissors}>
          {RESPONSE_TEXT.treeTrimmed(omitted)}
        </Notice>
      )}
      <div dir="ltr" className="p-3">
        <JsonView key={epoch.id} data={value} shouldExpandNode={shouldExpandNode} beforeExpandChange={beforeExpandChange} style={JSON_STYLE} />
      </div>
    </>
  )
})

function HtmlPreview({ response }) {
  const [loadedFor, setLoadedFor] = useState(null)
  const remote = loadedFor === response
  const srcDoc = useMemo(() => previewDocument(response.body, { remote, url: response.url }), [response, remote])
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Notice icon={ShieldCheck}>
        {remote ? PREVIEW_TEXT.loaded : PREVIEW_TEXT.blocked}
        <button type="button" onClick={() => setLoadedFor(remote ? null : response)} className="ms-2 font-medium underline">
          {remote ? PREVIEW_TEXT.block : PREVIEW_TEXT.load}
        </button>
      </Notice>
      <iframe srcDoc={srcDoc} title={RESPONSE_TEXT.previewTitle} sandbox="" referrerPolicy="no-referrer" className="block min-h-0 w-full flex-1 border-none bg-white" />
    </div>
  )
}

function ResponseBody({ response, kind, view, json, xml, formatted, filtered, highlight, binary, epoch, onSave, onChooseView }) {
  if (kind === BODY_KINDS.EMPTY) {
    return (
      <EmptyState
        icon={FileX}
        title={RESPONSE_TEXT.emptyTitle}
        description={RESPONSE_TEXT.emptyDescription(response.status)}
      />
    )
  }
  if (view === 'hex' || isFormat(view)) return <BinaryViews response={response} view={view} binary={binary} highlight={highlight} />
  if (kind === BODY_KINDS.UNDECODABLE && view !== 'raw') return <UndecodableBody onChooseView={onChooseView} />
  if (kind === BODY_KINDS.BINARY) return <BinaryBody response={response} onSave={onSave} />
  if (view === 'pretty' && xml !== null) return <TextBody text={xml} highlight={highlight} />
  if (view === 'pretty') return <PrettyBody json={json} formatted={formatted} filtered={filtered} highlight={highlight} epoch={epoch} />
  if (view === 'raw') return <TextBody text={filtered ? filtered.text : response.body} highlight={highlight} />
  if (kind === BODY_KINDS.HTML) return <HtmlPreview response={response} />
  return <MediaPreview response={response} kind={kind} />
}

function ErrorAction({ response, onExplain, onTrust, onRetry }) {
  if (response.error === RESTRICTED_ERROR && onTrust) return <Button size="sm" variant="outline" onClick={onTrust}>{WORKSPACE_TEXT.trust}</Button>
  if (isBlocked(response) || isCappedTimeout(response)) return <BlockedActions />
  if (response.error === TIMEOUT_ERROR) return <SettingsAction />
  if (response.error === UNAVAILABLE_ERROR) return <DesktopAppLink />
  if (response.error === RELAY_ERROR) return <RelayActions onRetry={onRetry} />
  return onExplain && <AiButton label={AI_TEXT.buttons.explainError} onClick={onExplain}>{AI_TEXT.buttons.explain}</AiButton>
}

const errorDescription = (response) => {
  const body = asSentence(unavailableBody(response, formatBytes(maxAttachmentBytes())) || errorBodyOf(response))
  const hint = errorHint(response)
  return hint ? `${body}\n\n${hint}` : body
}

function ErrorBody({ response, onExplain, onTrust, onRetry }) {
  const title = lookup(ERROR_TITLES, response.error) || RESPONSE_TEXT.requestFailed
  return <EmptyState icon={AlertTriangle} title={title} description={errorDescription(response)} className="whitespace-pre-line" action={<ErrorAction response={response} onExplain={onExplain} onTrust={onTrust} onRetry={onRetry} />} />
}

function StatusSummary({ response }) {
  if (response.error) {
    const label = response.error === RESTRICTED_ERROR ? RESPONSE_TEXT.error : lookup(ERROR_TITLES, response.error) || RESPONSE_TEXT.error
    return (
      <>
        <Badge variant="serverError">{label}</Badge>
        <SimulationMarker response={response} />
      </>
    )
  }
  const timing = `${RESPONSE_TEXT.milliseconds(response.durationMs)} · ${formatBytes(response.size)}`
  const detail = [timing, breakdownTitle(response.timeline)].filter(Boolean).join('\n\n')
  return (
    <>
      <Badge variant={statusVariant(response)} title={response.status} className="min-w-0 shrink font-mono">
        <span className="truncate">{response.status}</span>
      </Badge>
      <span title={detail} className={cn('min-w-0 truncate font-mono text-2xs text-muted-foreground', TIMING_VISIBILITY)}>{timing}</span>
      <SimulationMarker response={response} />
      <ProxyMarker response={response} />
    </>
  )
}

const tabItem = (value, badge = null, marked = false) => ({
  value,
  label: RESPONSE_TEXT.tabs[value],
  marked,
  detail: badge,
  content: <>{RESPONSE_TEXT.tabs[value]}{badge}</>,
})

const callsBadge = (count) => (count === 0 ? null : <>{' '}<TabCount>{count > CALLS_BADGE_MAX ? RESPONSE_TEXT.cappedCount(CALLS_BADGE_MAX) : count}</TabCount></>)

function CallsTab({ calls, entry, loading, onExport, onShowResponse }) {
  if (calls.length === 0 && loading) return <SkeletonLines label={RESPONSE_TEXT.sending} lines={6} />
  if (calls.length === 0) return <EmptyState icon={BarChart3} title={RESPONSE_TEXT.noCallsTitle} description={RESPONSE_TEXT.noCallsDescription} />
  return (
    <Suspense fallback={null}>
      <CallsExplorer key={historyIdentityOf(entry)} calls={calls} entry={entry} onExport={onExport} onShowResponse={onShowResponse} />
    </Suspense>
  )
}

function responseTabs({ hasResult, hasTimeline, hasRequest, showsTests, headers, cookies, calls, tests }) {
  return [
    tabItem(TAB_BODY),
    hasResult && tabItem(TAB_HEADERS, <TabCount>{headers.length}</TabCount>, headers.length > 0),
    hasResult && tabItem(TAB_COOKIES, <TabCount>{cookies.length}</TabCount>, cookies.length > 0),
    hasRequest && tabItem(TAB_REQUEST),
    hasTimeline && tabItem(TAB_TIMELINE),
    showsTests && tabItem(TAB_TESTS, <TabCount tone={testTone(tests)}>{countPassed(tests.results)}/{tests.results.length}</TabCount>, true),
    tabItem(TAB_CONSOLE),
    tests?.visualization && tabItem(TAB_VISUALIZE),
    tabItem(TAB_CALLS, callsBadge(calls.length), calls.length > 0),
  ].filter(Boolean)
}

const KEY_SHARE_STEP = 5

const KEY_SHARE_SIGNS = { [BLOCK_AXIS]: { ArrowUp: 1, ArrowDown: -1 }, [INLINE_AXIS]: { ArrowLeft: 1, ArrowRight: -1 } }

const PRIMARY_BUTTON = 0

const isInline = (axis) => axis === INLINE_AXIS

const growthSign = (axis) => (isInline(axis) && isRtl() ? -1 : 1)

const sizeOf = (axis, element) => element.getBoundingClientRect()[isInline(axis) ? 'width' : 'height']

const pointerOffset = (axis, event) => (isInline(axis) ? event.clientX : event.clientY)

const minimumOf = (axis, element) => parseFloat(getComputedStyle(element)[isInline(axis) ? 'minWidth' : 'minHeight']) || 0

const requestFloor = (axis, split) => minimumOf(axis, split.firstElementChild)

function sizeLimits(axis, panel) {
  const split = panel.parentElement
  const available = sizeOf(axis, split)
  const lowest = minimumOf(axis, panel)
  const handle = sizeOf(axis, panel.previousElementSibling)
  return { available, lowest, highest: Math.max(lowest, available - handle - requestFloor(axis, split)) }
}

const rememberedShares = () => ({ [BLOCK_AXIS]: rememberedResponseShare(BLOCK_AXIS), [INLINE_AXIS]: rememberedResponseShare(INLINE_AXIS) })

const isSideBySide = (panel) => getComputedStyle(panel.parentElement).flexDirection.startsWith('row')

function useSplitAxis(panelRef, docked) {
  const [axis, setAxis] = useState(BLOCK_AXIS)

  useEffect(() => {
    const panel = panelRef.current
    if (docked || !panel) return undefined
    const update = () => setAxis(isSideBySide(panel) ? INLINE_AXIS : BLOCK_AXIS)
    const observer = new ResizeObserver(update)
    observer.observe(panel)
    update()
    return () => observer.disconnect()
  }, [panelRef, docked])

  return axis
}

function usePanelResize(docked) {
  const [shares, setShares] = useState(rememberedShares)
  const [isDragging, setIsDragging] = useState(false)
  const containerRef = useRef(null)
  const axis = useSplitAxis(containerRef, docked)
  const panelShare = shares[axis]

  const showShare = useCallback((share) => setShares((current) => ({ ...current, [axis]: share })), [axis])

  const keepShare = useCallback((share) => {
    showShare(share)
    rememberResponseShare(axis, share)
  }, [axis, showShare])

  const startDrag = useCallback((event) => {
    if (event.button !== PRIMARY_BUTTON) return
    event.preventDefault()
    const handle = event.currentTarget
    handle.setPointerCapture(event.pointerId)
    const { available, lowest, highest } = sizeLimits(axis, containerRef.current)
    const start = pointerOffset(axis, event)
    const startSize = sizeOf(axis, containerRef.current)
    const sign = growthSign(axis)
    let share = (startSize / available) * 100
    setIsDragging(true)

    const handleMove = (moveEvent) => {
      const size = clamp(startSize + sign * (start - pointerOffset(axis, moveEvent)), lowest, highest)
      share = (size / available) * 100
      showShare(share)
    }

    const handleEnd = () => {
      setIsDragging(false)
      rememberResponseShare(axis, share)
      handle.removeEventListener('pointermove', handleMove)
      handle.removeEventListener('lostpointercapture', handleEnd)
    }

    handle.addEventListener('pointermove', handleMove)
    handle.addEventListener('lostpointercapture', handleEnd)
  }, [axis, showShare])

  const resetSize = useCallback(() => keepShare(DEFAULT_RESPONSE_SHARE), [keepShare])

  const nudgeSize = (event) => {
    const sign = KEY_SHARE_SIGNS[axis][event.key]
    if (!sign) return
    event.preventDefault()
    const { available, lowest, highest } = sizeLimits(axis, containerRef.current)
    keepShare(clamp(panelShare + sign * growthSign(axis) * KEY_SHARE_STEP, (lowest / available) * 100, (highest / available) * 100))
  }

  return { containerRef, axis, panelShare, isDragging, startDrag, resetSize, nudgeSize }
}

function collapseIcon(isBeside, isCollapsed) {
  if (isBeside) return isCollapsed ? ChevronLeft : ChevronRight
  return isCollapsed ? ChevronUp : ChevronDown
}

function panelStyleFor(isFullscreen, isCollapsed, panelShare, docked) {
  if (isFullscreen) return { position: 'fixed', inset: 0, zIndex: 40 }
  if (docked) return { flex: '1 1 auto', minHeight: 0 }
  if (isCollapsed) return { flex: '0 0 auto' }
  return { flex: `0 1 ${panelShare}%`, minHeight: MIN_RESPONSE_HEIGHT_PX }
}

const Unmarked = ({ className }) => <span aria-hidden="true" className={className} />

const markOf = (isShown) => (isShown ? Check : Unmarked)

function ChoiceOutcome({ call }) {
  return (
    <span className="flex items-center gap-1.5 font-mono text-2xs tabular-nums">
      <CallStatus call={call} />
      {call.durationMs !== null && <span>{durationText(call.durationMs)}</span>}
      {call.size !== null && <span>{sizeText(call.size)}</span>}
    </span>
  )
}

const choiceLabel = (entry, call) => [formatTime(entry.at), call.host, call.query, sourceText(entry.source)].filter(Boolean).join(' · ')

function historyMenuItems(choices, past, hasLatest, select, exportHar, forget, clearRequest) {
  const latest = hasLatest ? [{ id: 'latest', label: HISTORY_TEXT.latest, icon: markOf(!past), onSelect: () => select(null) }] : []
  const entries = choices.map((entry) => {
    const call = entry.call || historyCallOf(entry.response, new Date(entry.at).toISOString())
    return {
      id: entry.key,
      label: choiceLabel(entry, call),
      icon: markOf(entry.key === past?.key),
      detail: <ChoiceOutcome call={call} />,
      onSelect: () => select(entry.key),
    }
  })
  const actions = [
    ...(forget && past?.call ? [{ id: 'forget', label: HISTORY_TEXT.deleteShown, onSelect: () => forget(past.call.responseId) }] : []),
    ...(clearRequest ? [{ id: 'clear', label: HISTORY_TEXT.clearRequest, onSelect: clearRequest }] : []),
    ...(exportHar ? [{ id: 'har', label: HISTORY_TEXT.exportHar, onSelect: exportHar }] : []),
  ].map((item, index) => (index === 0 ? { ...item, separated: true } : item))
  return [...latest, ...entries, ...actions]
}

function PastResponseNotice({ past, inEditor, canCompare, onCompare, onBack, onOpenSent }) {
  const source = sourceText(past.source)
  return (
    <Notice icon={History}>
      {source ? HISTORY_TEXT.showingFrom({ time: formatTime(past.at), source }) : HISTORY_TEXT.showing(formatTime(past.at))}{' '}
      {inEditor && `${HISTORY_TEXT.inEditor} `}
      {canCompare && (
        <>
          <button type="button" className={LINK_BUTTON} onClick={onCompare}>{HISTORY_TEXT.compare}</button>
          {' · '}
        </>
      )}
      {onOpenSent && past.request && (
        <>
          <button type="button" className={LINK_BUTTON} onClick={() => onOpenSent(past.request)}>{HISTORY_TEXT.openSent}</button>
          {onBack && ' · '}
        </>
      )}
      {onBack && <button type="button" className={LINK_BUTTON} onClick={onBack}>{HISTORY_TEXT.back}</button>}
    </Notice>
  )
}

export const ResponsePanel = memo(function ResponsePanel({ tabId, response, history = NO_HISTORY, tests, loading, docked = false, jsonDepth = '', method = '', onJsonDepthChange, onDownload, onSaveSent, onExportHar, onExportCalls, onReadKept, onForgetKept, onRemoveHistory, onOpenSent, onShowPast, onLeavePast, preferredResponse = null, onSaveExample, onExplain, onTrust, onRetry }) {
  const usesHostedRelay = useUsesHostedRelay()
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [chosenTab, setActiveTab] = useState(TAB_BODY)
  const [selectedView, setSelectedView] = useState(null)
  const [selectedKind, setSelectedKind] = useState(null)
  const [historyMenu, setHistoryMenu] = useState(null)
  const [isComparing, setIsComparing] = useState(false)
  const [isAddingChecks, setIsAddingChecks] = useState(false)
  const historyEntry = useAppStore((state) => selectTabHistoryEntry(state, tabId))
  const calls = useMemo(() => callsOf(historyEntry), [historyEntry])
  const { containerRef, axis, panelShare, isDragging, startDrag, resetSize, nudgeSize } = usePanelResize(docked)
  const isBeside = isInline(axis)

  const { choices, past, isChosen, latestEntry, choose } = useEarlierResponses({ tabId, history, calls, response, loading, preferredKey: preferredResponse, onReadKept })
  const pastKey = isChosen && past?.request && onShowPast ? past.key : null
  const pastRef = useRef(past)
  pastRef.current = past

  useEffect(() => {
    if (!pastKey) return undefined
    onShowPast(tabId, pastRef.current)
    return () => onLeavePast(tabId)
  }, [tabId, pastKey, onShowPast, onLeavePast])
  const shown = loading ? null : past ? past.response : response
  const hasResult = Boolean(shown && !shown.error)
  const detectedKind = useMemo(() => (hasResult ? bodyKind(shown) : BODY_KINDS.EMPTY), [hasResult, shown])
  const text = detectedKind === BODY_KINDS.UNDECODABLE ? shown.body : textBody(shown)
  const canViewAs = TEXT_KINDS.includes(detectedKind)
  const kind = canViewAs && selectedKind ? selectedKind : detectedKind
  const isLarge = canViewAs && kind !== BODY_KINDS.HTML && text.length > LARGE_BODY_CHARS
  const canFormat = isLarge && looksLikeJson(text)
  const json = useMemo(() => (kind === BODY_KINDS.JSON && !isLarge ? parseJsonBody(text) : null), [kind, isLarge, text])
  const xml = useMemo(() => (kind === BODY_KINDS.XML && !isLarge ? formatXml(text).text ?? null : null), [kind, isLarge, text])
  const { formatted, format } = useOffThreadFormat(text)
  const views = viewsFor(kind, text !== '', json !== null || xml !== null || formatted.text !== null, shown)
  const unreadKind = selectedKind && !isLarge && ((kind === BODY_KINDS.JSON && json === null) || (kind === BODY_KINDS.XML && xml === null)) ? kind : null
  const view = views.includes(selectedView) ? selectedView : views[0]
  const binary = useBinaryBody(hasResult ? shown : null, view)
  const headers = shown?.headers || []
  const cookies = shown?.cookies || []
  const showsTests = hasTestOutput(tests)
  const hasBody = hasResult && kind !== BODY_KINDS.EMPTY
  const isOpen = isFullscreen || !isCollapsed
  const hasTimeline = Boolean(shown?.timeline)
  const authored = (past ?? latestEntry)?.request
  const sentView = useMemo(() => (shown ? sentViewOf(shown, authored) : null), [shown, authored])
  const hasRequest = sentView !== null
  const tabItems = responseTabs({ hasResult, hasTimeline, hasRequest, showsTests, headers, cookies, calls, tests })
  const activeTab = tabItems.some((item) => item.value === chosenTab) ? chosenTab : TAB_BODY
  const showsBody = isOpen && activeTab === TAB_BODY
  const showsTabs = isOpen && (hasResult || hasTimeline || hasRequest || calls.length > 0)

  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [matchIndex, setMatchIndex] = useState(0)
  const defaultDepth = useMemo(() => responseDefaultDepth(method, json), [method, json])
  const baseDepth = requestDepth(jsonDepth, defaultDepth)
  const treeView = useTreeView(shown, tabId, jsonDepth, baseDepth)
  const filterPath = treeView?.view.filterPath ?? ''
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS)
  const debouncedPath = useDebouncedValue(filterPath, SEARCH_DEBOUNCE_MS, shown)

  const filter = useOffThreadFilter(text, json !== null || canFormat, debouncedPath, json !== null)
  const filtered = filter.active && !filter.error ? filter : null
  const canSearch = showsBody && hasBody && isTextView(view) && (!isFormat(view) || binary.status === BINARY_DONE)
  const searching = searchOpen && canSearch && debouncedQuery !== ''
  const searchText = useMemo(() => {
    if (!searching) return ''
    if (filtered) return filtered.text
    if (isFormat(view)) return binary.text ?? ''
    if (view === 'pretty') return xml ?? formatted.text ?? JSON.stringify(json, null, 2)
    return text
  }, [searching, view, filtered, json, text, formatted.text, binary.text])
  const matches = useMemo(() => findMatches(searchText, debouncedQuery), [searchText, debouncedQuery])
  const activeMatch = Math.min(matchIndex, Math.max(matches.length - 1, 0))
  const highlight = searching ? { matches, length: debouncedQuery.length, index: activeMatch } : null
  const copyText = isFormat(view) ? binary.text ?? '' : filtered ? filtered.text : text
  const treeValue = view === 'pretty' && formatted.text === null && !highlight ? (filtered ? filtered.value : json) : null
  const hasTree = treeValue !== null && typeof treeValue === 'object'
  const nesting = useMemo(() => (hasTree ? deepestLevel(trimmedTree(treeValue).value) : 0), [hasTree, treeValue])
  const epoch = useTreeEpoch(treeView, filtered ? debouncedPath : '', hasTree, nesting)
  const rememberDepth = onJsonDepthChange && !past && !docked ? () => {
    const setting = settingOfDepth(epoch.depth)
    adoptSetting(epoch, setting)
    onJsonDepthChange(setting)
  } : null

  useEffect(() => setActiveTab(TAB_BODY), [tabId])

  useEffect(() => {
    setSelectedView(null)
    setSearchOpen(false)
    setQuery('')
  }, [response])

  useEffect(() => setSelectedKind(null), [shown])

  const revealJump = useCallback(({ tab, query: text }) => {
    setActiveTab(tab)
    if (tab !== TAB_BODY) return
    setSearchOpen(true)
    setQuery(text)
  }, [])
  useResponseJump(tabId, revealJump)

  useEffect(() => setMatchIndex(0), [debouncedQuery, view, filtered])

  const stepMatch = useCallback((direction) => setMatchIndex(stepIndex(activeMatch, matches.length, direction)), [activeMatch, matches.length])
  const closeSearch = useCallback(() => {
    setSearchOpen(false)
    setQuery('')
    containerRef.current?.focus()
  }, [containerRef])
  const handleKeyDown = (event) => {
    if (!canSearch || !(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 'f') return
    event.preventDefault()
    setSearchOpen(true)
  }

  const openHistory = (event) => {
    const { left, bottom } = event.currentTarget.getBoundingClientRect()
    setHistoryMenu(historyMenu ? null : { x: left, y: bottom + MENU_GAP_PX })
  }

  const showCallResponse = (call) => {
    choose(call.responseId)
    setActiveTab(TAB_BODY)
  }

  const toggleFullscreen = useCallback(() => setIsFullscreen((current) => !current), [])
  const toggleCollapse = useCallback(() => setIsCollapsed((current) => !current), [])

  const renderContent = () => {
    if (activeTab === TAB_CALLS) return <CallsTab calls={calls} entry={historyEntry} loading={loading} onExport={onExportCalls} onShowResponse={onReadKept ? showCallResponse : null} />
    if (loading) return <SkeletonLines label={RESPONSE_TEXT.sending} lines={6} />
    if (past?.pending) return <SkeletonLines label={HISTORY_TEXT.loadingKept} lines={6} />
    if (past?.gone) return <EmptyState icon={FileX} title={HISTORY_TEXT.gone} description={HISTORY_TEXT.goneDescription} />
    if (!shown) return <FeatureEmpty surface="response" icon={FileText} title={RESPONSE_TEXT.noResponseTitle} description={RESPONSE_TEXT.noResponseDescription} />
    if (activeTab === TAB_REQUEST && hasRequest) return <Suspense fallback={null}><SentRequestTab view={sentView} sent={shown.sent} onSaveSent={past ? undefined : onSaveSent} /></Suspense>
    if (activeTab === TAB_TIMELINE && hasTimeline) return <Suspense fallback={null}><TimelineTab timeline={shown.timeline} simulated={shown.simulated} proxy={shown.proxy} /></Suspense>
    if (shown.error) return <ErrorBody response={shown} onExplain={onExplain} onTrust={onTrust} onRetry={onRetry} />
    if (activeTab === TAB_TESTS && showsTests) return <TestResults tests={tests} />
    if (activeTab === TAB_CONSOLE) return <ConsolePanel />
    if (activeTab === TAB_VISUALIZE && tests?.visualization) return <VisualizeTab html={tests.visualization} />
    if (activeTab === TAB_HEADERS) {
      if (headers.length === 0) return <EmptyState icon={List} title={RESPONSE_TEXT.noHeadersTitle} description={RESPONSE_TEXT.noHeadersDescription} />
      return <div dir="ltr"><DataTable columns={headerColumns()} rows={headers} /></div>
    }
    if (activeTab === TAB_COOKIES) {
      if (cookies.length === 0) return <EmptyState icon={Cookie} title={RESPONSE_TEXT.noCookiesTitle} description={RESPONSE_TEXT.noCookiesDescription} />
      return <div dir="ltr"><DataTable columns={cookieColumns()} rows={cookies} /></div>
    }
    return (
      <ResponseBody
        response={shown}
        kind={kind}
        view={view}
        json={json}
        xml={xml}
        formatted={formatted.text}
        filtered={filtered}
        highlight={highlight}
        binary={binary}
        epoch={epoch}
        onSave={past ? undefined : onDownload}
        onChooseView={setSelectedView}
      />
    )
  }

  return (
    <>
      {isOpen && !isFullscreen && !docked && (
        <div
          role="separator"
          tabIndex={0}
          aria-orientation={isBeside ? 'vertical' : 'horizontal'}
          aria-label={RESPONSE_TEXT.resize}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(panelShare)}
          title={isBeside ? RESPONSE_TEXT.resizeHintBeside : RESPONSE_TEXT.resizeHint}
          onPointerDown={startDrag}
          onKeyDown={nudgeSize}
          onDoubleClick={resetSize}
          className={cn(
            'relative shrink-0 touch-none border-border',
            isBeside ? 'z-10 w-1 cursor-col-resize border-s after:absolute after:inset-y-0 after:-inset-x-1' : 'h-1 cursor-row-resize border-t max-sm:after:absolute max-sm:after:inset-x-0 max-sm:after:-inset-y-2.5',
            isDragging ? 'bg-ring' : 'hover:bg-ring',
          )}
        />
      )}

      <section
        ref={containerRef}
        aria-label={RESPONSE_TEXT.panel}
        data-pane="response"
        data-collapsed={isCollapsed && !isFullscreen ? '' : undefined}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className={cn('flex min-h-0 flex-col bg-background outline-none', (isFullscreen || (isCollapsed && !isBeside)) && 'border-t border-border')}
        style={panelStyleFor(isFullscreen, isCollapsed, panelShare, docked)}
      >
        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex min-h-0 flex-1 flex-col">
          <Toolbar className={cn("h-auto min-h-10 flex-wrap gap-y-0 ps-1.5 pe-1.5", !isOpen && "border-b-0")}>
            <div className={cn(TOOLBAR_ROW, "flex min-w-40 flex-1 items-center gap-2")}>
              {!isFullscreen && !docked && (
                <IconButton
                  label={isCollapsed ? RESPONSE_TEXT.expand : RESPONSE_TEXT.collapse}
                  icon={collapseIcon(isBeside, isCollapsed)}
                  mirrored={isBeside}
                  onClick={toggleCollapse}
                />
              )}
              {showsTabs ? (
                <OverflowTabsList
                  label={RESPONSE_TEXT.sections}
                  items={tabItems}
                  moreLabel={RESPONSE_TEXT.more}
                  moreHint={RESPONSE_TEXT.moreHint}
                  className="ps-1.5"
                />
              ) : (
                <SectionLabel className="ps-1.5">{RESPONSE_TEXT.panel}</SectionLabel>
              )}
            </div>

            <div className="ms-auto flex min-w-0 max-w-full items-center gap-2">
              <div role="status" className={cn(TOOLBAR_ROW, "flex min-w-0 items-center gap-2")}>
                {loading && <span className="sr-only">{RESPONSE_TEXT.sending}</span>}
                {shown && <StatusSummary response={shown} />}
                {showsTests && !past && tests.results.length > 0 && (
                  <span className="sr-only">{RESPONSE_TEXT.checksPassed(countPassed(tests.results), tests.results.length)}</span>
                )}
              </div>

              <div className={cn(TOOLBAR_ROW, "flex shrink-0 items-center gap-1")}>
                {choices.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={HISTORY_TEXT.menuCount(choices.length)}
                    title={HISTORY_TEXT.menuCount(choices.length)}
                    aria-haspopup="menu"
                    aria-expanded={Boolean(historyMenu)}
                    onClick={openHistory}
                    className="h-7 gap-1 px-1.5 tabular-nums"
                  >
                    <History aria-hidden="true" />
                    {formatNumber(choices.length)}
                  </Button>
                )}
                {canSearch && (
                  <IconButton
                    label={searchOpen ? RESPONSE_TEXT.closeSearch : RESPONSE_TEXT.searchBody(shortcutLabel("F"))}
                    icon={Search}
                    onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
                  />
                )}
                {showsBody && copyText && <CopyButton text={copyText} />}
                {hasBody && !past && onDownload && <IconButton label={RESPONSE_TEXT.downloadBody} icon={Download} onClick={onDownload} />}
                {onExplain && isFailedResponse(shown) && !shown.error && <IconButton label={AI_TEXT.buttons.explain} icon={MessageCircleQuestion} onClick={onExplain} />}
                {canSaveAsExample(shown) && !past && onSaveExample && <IconButton label={RESPONSE_TEXT.saveExample} icon={BookmarkPlus} onClick={onSaveExample} />}
                {canProposeChecks(shown) && !past && !docked && <IconButton label={RESPONSE_CHECKS_TEXT.button} icon={ListPlus} onClick={() => setIsAddingChecks(true)} />}
                <IconButton
                  label={isFullscreen ? RESPONSE_TEXT.exitFullscreen : RESPONSE_TEXT.fullscreen}
                  icon={isFullscreen ? Minimize2 : Maximize2}
                  onClick={toggleFullscreen}
                />
              </div>
            </div>
          </Toolbar>

          {isOpen && past && (
            <PastResponseNotice past={past} inEditor={pastKey !== null} canCompare={Boolean(latestEntry && past.response)} onCompare={() => setIsComparing(true)} onBack={response ? () => choose(null) : null} onOpenSent={onOpenSent} />
          )}

          {isOpen && past?.bodyOmitted && (
            <Notice tone="warning" icon={FileX}>{HISTORY_TEXT.bodyNotKept(formatBytes(past.response?.size ?? 0))}</Notice>
          )}

          {isOpen && hasResult && shown.truncated && (
            <Notice tone="warning" icon={Scissors} action={usesHostedRelay && <BlockedActions />}>
              {usesHostedRelay ? `${RESPONSE_TEXT.truncated(formatBytes(shown.size))} ${RESPONSE_TEXT.truncatedRelayed}` : RESPONSE_TEXT.truncated(formatBytes(shown.size))}
            </Notice>
          )}

          {isOpen && <UnresolvedNotice response={shown} tabId={tabId} />}

          {showsBody && isLarge && formatted.status !== FORMAT_DONE && (
            <LargeBodyNotice size={formatBytes(shown.size)} canFormat={canFormat} formatted={formatted} onFormat={format} />
          )}

          {showsBody && views.length > 1 && (
            <Toolbar>
              <SegmentedControl
                label={RESPONSE_TEXT.bodyView}
                options={views.map((option) => ({ value: option, label: RESPONSE_TEXT.views[option] }))}
                value={view}
                onChange={setSelectedView}
              />
              {canViewAs && <ViewAs value={kind} onChange={setSelectedKind} />}
              {epoch && nesting >= 1 && (
                <TreeControls
                  depth={epoch.depth}
                  isRemembered={epoch.depth === baseDepth}
                  isOpenedBeyond={opensBeyondLevel(epoch, defaultDepth)}
                  canExpandMore={hasUnopenedNodes(epoch)}
                  collapseTo={collapseTarget(epoch, defaultDepth)}
                  onChoose={(next) => chooseDepth(epoch, next)}
                  onExpandAll={() => expandAll(epoch)}
                  onRemember={rememberDepth}
                />
              )}
            </Toolbar>
          )}

          {showsBody && unreadKind && (
            <Notice tone="warning" icon={FileText}>{RESPONSE_TEXT.viewAsFailed(RESPONSE_TEXT.viewAsKinds[unreadKind])}</Notice>
          )}

          {showsBody && hasBody && (json !== null || canFormat) && (
            <FilterBar path={filterPath} onPathChange={(path) => setFilterPath(treeView, path)} error={filter.error} />
          )}

          {searchOpen && canSearch && (
            <SearchBar
              query={query}
              onQueryChange={setQuery}
              index={activeMatch}
              count={matches.length}
              capped={matches.length >= MAX_MATCHES}
              onStep={stepMatch}
              onClose={closeSearch}
            />
          )}

          {isOpen && (
            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden [overflow-wrap:anywhere]">
              <ProtocolBody response={shown} isLoading={loading} isBodyShown={activeTab === TAB_BODY}>
                {renderContent()}
              </ProtocolBody>
            </div>
          )}
        </Tabs>
      </section>
      {historyMenu && (
        <ContextMenu position={historyMenu} title={HISTORY_TEXT.menu} items={historyMenuItems(choices, past, Boolean(response), choose, onExportHar && (() => onExportHar(history)), onForgetKept, onRemoveHistory && historyEntry ? () => onRemoveHistory(historyEntry.id) : null)} onClose={() => setHistoryMenu(null)} />
      )}
      {isComparing && past?.response && latestEntry && (
        <Suspense fallback={null}>
          <ResponseCompareDialog earlier={past} latest={latestEntry} onClose={() => setIsComparing(false)} />
        </Suspense>
      )}
      {isAddingChecks && shown && (
        <Suspense fallback={null}>
          <AddChecksDialog response={shown} onClose={() => setIsAddingChecks(false)} />
        </Suspense>
      )}
    </>
  )
})
