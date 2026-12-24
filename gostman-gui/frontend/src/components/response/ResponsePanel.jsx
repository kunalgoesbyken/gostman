import { Suspense, memo, useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { BookmarkPlus, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Copy, Download, FileText, FileX, Filter, History, ListPlus, Loader2, Maximize2, MessageCircleQuestion, Minimize2, Scissors, Search } from "lucide-react"
import { FilterBar, SearchBar } from "./ResponseSearchBar"
import { ViewAs } from "./ViewAs"
import { BINARY_DONE, useBinaryBody } from "../../hooks/useBinaryBody"
import { isFormat } from "../../lib/binary/formats"
import { useResponseJump } from "../../hooks/useResponseJump"
import { useEarlierResponses } from "../../hooks/useEarlierResponses"
import { useDebouncedValue } from "../../hooks/useDebouncedValue"
import { FORMAT_DONE, useOffThreadFilter, useOffThreadFormat } from "../../hooks/useOffThreadJson"
import { stepIndex } from "../../lib/response/responseSearch"
import { MAX_MATCHES } from "../../lib/response/textSearch"
import { useMatches } from "../../hooks/useOffThreadText"
import { ContextMenu } from "../ui/ContextMenu"
import { Button, IconButton } from "../ui/button"
import { formatNumber } from "../../lib/i18n/format"
import { Notice, STACKED_TOOLBAR, SectionLabel, Toolbar } from "../ui/panel"
import { ProtocolBody } from "../request/ProtocolBody"
import { SegmentedControl } from "../ui/segmented"
import { OverflowTabsList, Tabs } from "../ui/tabs"
import { countPassed, hasTestOutput } from "./TestResults"
import { UnresolvedNotice } from "../variables/UnresolvedNotice"
import { ResponseHint } from "./ResponseHint"
import { useClipboardCopy } from "../../hooks/useClipboardCopy"
import { useUsesHostedRelay } from "../../lib/storage/relay"
import { BlockedActions } from "./ErrorActions"
import { formatBytes } from "../../lib/byteSize"
import { isFailedResponse } from "../../lib/ai/tasks"
import { shortcutLabel } from "../../lib/shell/platform"
import { AI_TEXT } from "../../lib/ai/aiText"
import { RESPONSE_CHECKS_TEXT } from "../../lib/request/checksText"
import { callsOf } from "../../lib/response/callHistory"
import { TAB_BODY } from "../../lib/response/responseTabs"
import { canSaveAsExample } from "../../lib/request/examples"
import { formatXml } from "../../lib/request/soap"
import { deepestLevel } from "../../lib/json/jsonTree"
import { requestDepth, responseDefaultDepth, settingOfDepth } from "../../lib/json/jsonDepth"
import { adoptSetting, chooseDepth, collapseTarget, expandAll, hasUnopenedNodes, opensBeyondLevel, setFilterPath, useTreeEpoch, useTreeView } from "../../lib/json/jsonTreeView"
import { LARGE_BODY_CHARS } from "../../lib/response/largeText"
import { RESPONSE_TEXT } from "../../lib/response/responseText"
import { REQUEST_BAR_TEXT } from "../../lib/request/requestBarText"
import { incompleteTextOf } from "../../lib/response/responseError"
import { canProposeChecks } from "../../lib/response/responseChecks"
import { sentViewOf } from "../../lib/response/sentView"
import { cn } from "../../lib/utils"
import { selectTabHistoryEntry, useAppStore } from "../../store/appStore"
import { MIN_RESPONSE_HEIGHT_PX } from "../../lib/shell/layout"
import { BODY_KINDS, TEXT_KINDS, bodyKind, linesOf, lineCount, looksLikeJson, parseJsonBody, textBody } from "../../lib/response/response"
import { lazyNamed } from '../../lib/shell/lazyNamed'
import { responseTabs } from "./responseTabItems"
import { LargeBodyNotice, TreeControls, viewsFor, isTextView } from "./ResponseBody"
import { StatusSummary } from "./ResponseStatus"
import { historyMenuItems, PastResponseNotice } from "./HistoryChoices"
import { ResponseContent } from "./ResponseContent"
import { usePanelResize, isInline } from "../../hooks/usePanelResize"
import { useStateFor } from "../../hooks/useStateFor"
import { useTableSource } from "../../hooks/useTableSource"

const ResponseCompareDialog = lazyNamed(() => import("./ResponseCompareDialog"), 'ResponseCompareDialog')
const AddChecksDialog = lazyNamed(() => import("../request/AddChecksDialog"), 'AddChecksDialog')

const HISTORY_TEXT = RESPONSE_TEXT.history

const SEARCH_DEBOUNCE_MS = 200
const NO_HISTORY = []
const MENU_GAP_PX = 4
const TOOLBAR_ROW = 'h-[calc(2.5rem-1px)]'

function CopyButton({ text }) {
  const { copied, copy } = useClipboardCopy(text)
  return <IconButton label={copied ? RESPONSE_TEXT.copied : RESPONSE_TEXT.copyBody} icon={copied ? Check : Copy} onClick={copy} />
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

export const ResponsePanel = memo(function ResponsePanel({ tabId, response, history = NO_HISTORY, tests, loading, receiving = null, docked = false, jsonDepth = '', method = '', onJsonDepthChange, onDownload, onSaveSent, onExportHar, onExportCalls, onReadKept, onForgetKept, onRemoveHistory, onOpenSent, onShowPast, onLeavePast, preferredResponse = null, onSaveExample, onExplain, onTrust, onRetry, onCancel }) {
  const usesHostedRelay = useUsesHostedRelay()
  const showNotice = useAppStore((state) => state.showNotice)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [chosenTab, setActiveTab] = useStateFor([tabId], TAB_BODY)
  const [selectedView, setSelectedView] = useStateFor([response], null)
  const [historyMenu, setHistoryMenu] = useState(null)
  const [comparing, setComparing] = useState(null)
  const [isAddingChecks, setIsAddingChecks] = useState(false)
  const historyEntry = useAppStore((state) => selectTabHistoryEntry(state, tabId))
  const calls = useMemo(() => callsOf(historyEntry), [historyEntry])
  const { containerRef, axis, panelShare, isDragging, startDrag, resetSize, nudgeSize } = usePanelResize(docked)
  const isBeside = isInline(axis)

  const { choices, past, isChosen, latestEntry, comparison, choose } = useEarlierResponses({ tabId, history, calls, response, loading, preferredKey: preferredResponse, onReadKept })
  const pastKey = isChosen && past?.request && onShowPast ? past.key : null
  const pastRef = useRef(past)
  pastRef.current = past

  useEffect(() => {
    if (!pastKey) return undefined
    onShowPast(tabId, pastRef.current)
    return () => onLeavePast(tabId)
  }, [tabId, pastKey, onShowPast, onLeavePast])
  const arriving = loading ? receiving : null
  const shown = arriving ?? (loading ? null : past ? past.response : response)
  const [selectedKind, setSelectedKind] = useStateFor([shown], null)
  const hasResult = Boolean(shown && !shown.error)
  const detectedKind = useMemo(() => (hasResult ? bodyKind(shown) : BODY_KINDS.EMPTY), [hasResult, shown])
  const rawText = detectedKind === BODY_KINDS.UNDECODABLE ? shown.body : textBody(shown)
  const canViewAs = TEXT_KINDS.includes(detectedKind)
  const kind = canViewAs && selectedKind ? selectedKind : detectedKind
  const lines = useMemo(() => (hasResult && kind === BODY_KINDS.JSON ? linesOf(shown) : null), [hasResult, kind, shown])
  const text = lines ? lines.text : rawText
  const isLarge = canViewAs && kind !== BODY_KINDS.HTML && text.length > LARGE_BODY_CHARS
  const canFormat = isLarge && looksLikeJson(text)
  const json = useMemo(() => (kind === BODY_KINDS.JSON && !isLarge ? parseJsonBody(text) : null), [kind, isLarge, text])
  const xml = useMemo(() => (kind === BODY_KINDS.XML && !isLarge ? formatXml(text).text ?? null : null), [kind, isLarge, text])
  const { formatted, format } = useOffThreadFormat(text)
  const table = useTableSource(text, kind === BODY_KINDS.JSON && (isLarge || json !== null), isLarge)
  const views = viewsFor(kind, text !== '', json !== null || xml !== null || formatted.text !== null, shown, table.lists.length > 0)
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

  const [searchOpen, setSearchOpen] = useStateFor([response], false)
  const [isFilterShown, setIsFilterShown] = useStateFor([response], false)
  const [query, setQuery] = useStateFor([response], '')
  const defaultDepth = useMemo(() => responseDefaultDepth(method, json), [method, json])
  const baseDepth = requestDepth(jsonDepth, defaultDepth)
  const treeView = useTreeView(shown, tabId, jsonDepth, baseDepth)
  const filterPath = treeView?.view.filterPath ?? ''
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS)
  const debouncedPath = useDebouncedValue(filterPath, SEARCH_DEBOUNCE_MS, shown)

  const filter = useOffThreadFilter(text, json !== null || canFormat, debouncedPath, json !== null)
  const filtered = filter.active && !filter.error ? filter : null
  const [matchIndex, setMatchIndex] = useStateFor([debouncedQuery, view, filtered], 0)
  const canSearch = showsBody && hasBody && isTextView(view) && (!isFormat(view) || binary.status === BINARY_DONE)
  const searching = searchOpen && canSearch && debouncedQuery !== ''
  const searchText = useMemo(() => {
    if (!searching) return ''
    if (filtered) return filtered.text
    if (isFormat(view)) return binary.text ?? ''
    if (view === 'pretty') return xml ?? formatted.text ?? JSON.stringify(json, null, 2)
    return rawText
  }, [searching, view, filtered, json, rawText, formatted.text, binary.text])
  const { matches, isPending: isCounting } = useMatches(searchText, debouncedQuery)
  const activeMatch = Math.min(matchIndex, Math.max(matches.length - 1, 0))
  const highlight = searching ? { matches, length: debouncedQuery.length, index: activeMatch } : null
  const hasFilterBar = showsBody && hasBody && view !== 'table' && (json !== null || canFormat)
  const copyText = isFormat(view) ? binary.text ?? '' : filtered ? filtered.text : rawText
  const treeValue = view === 'pretty' && formatted.text === null && !highlight ? (filtered ? filtered.value : json) : null
  const hasTree = treeValue !== null && typeof treeValue === 'object'
  const nesting = useMemo(() => (hasTree ? deepestLevel(treeValue) : 0), [hasTree, treeValue])
  const epoch = useTreeEpoch(treeView, filtered ? debouncedPath : '', hasTree, nesting)
  const rememberDepth = onJsonDepthChange && !past && !docked ? () => {
    const setting = settingOfDepth(epoch.depth)
    adoptSetting(epoch, setting)
    onJsonDepthChange(setting)
  } : null

  const startCompare = async () => {
    if (!comparison) {
      showNotice(HISTORY_TEXT.compareNeedsTwo)
      return
    }
    const [earlier, latest] = await comparison.read()
    if (earlier && latest) setComparing({ earlier, latest })
    else showNotice(HISTORY_TEXT.compareGone)
  }
  const startCompareRef = useRef(startCompare)
  startCompareRef.current = startCompare

  const revealJump = useCallback(({ tab, query: text, compare }) => {
    if (compare) {
      startCompareRef.current()
      return
    }
    setActiveTab(tab)
    if (tab !== TAB_BODY) return
    setSearchOpen(true)
    setQuery(text)
  }, [setActiveTab, setSearchOpen, setQuery])
  useResponseJump(tabId, revealJump)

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

  const bodyProps = { kind, view, json, xml, formatted: formatted.text, filtered, highlight, binary, epoch, table, onSave: past ? undefined : onDownload, onChooseView: setSelectedView }

  const toggleFullscreen = useCallback(() => setIsFullscreen((current) => !current), [])
  const toggleCollapse = useCallback(() => setIsCollapsed((current) => !current), [])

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
                {hasFilterBar && (
                  <IconButton
                    label={isFilterShown ? RESPONSE_TEXT.hideFilter : RESPONSE_TEXT.showFilter}
                    icon={Filter}
                    aria-pressed={isFilterShown || filterPath !== ''}
                    onClick={() => setIsFilterShown(!isFilterShown)}
                    className="hidden [@media(max-height:700px)]:inline-flex"
                  />
                )}
                {showsBody && copyText && <CopyButton text={copyText} />}
                {hasBody && !past && !arriving && onDownload && <IconButton label={RESPONSE_TEXT.downloadBody} icon={Download} onClick={onDownload} />}
                {onExplain && isFailedResponse(shown) && !shown.error && <IconButton label={AI_TEXT.buttons.explain} icon={MessageCircleQuestion} onClick={onExplain} />}
                {canSaveAsExample(shown) && !past && !arriving && onSaveExample && <IconButton label={RESPONSE_TEXT.saveExample} icon={BookmarkPlus} onClick={onSaveExample} />}
                {canProposeChecks(shown) && !past && !arriving && !docked && <IconButton label={RESPONSE_CHECKS_TEXT.button} icon={ListPlus} onClick={() => setIsAddingChecks(true)} />}
                <IconButton
                  label={isFullscreen ? RESPONSE_TEXT.exitFullscreen : RESPONSE_TEXT.fullscreen}
                  icon={isFullscreen ? Minimize2 : Maximize2}
                  onClick={toggleFullscreen}
                />
              </div>
            </div>
          </Toolbar>

          {isOpen && past && (
            <PastResponseNotice past={past} inEditor={pastKey !== null} compare={past.response && comparison ? { isLatestShown: comparison.isLatestShown, onSelect: startCompare } : null} onBack={response ? () => choose(null) : null} onOpenSent={onOpenSent} />
          )}

          {isOpen && past?.bodyOmitted && (
            <Notice tone="warning" icon={FileX}>{HISTORY_TEXT.bodyNotKept(formatBytes(past.response?.size ?? 0))}</Notice>
          )}

          {isOpen && hasResult && shown.truncated && (
            <Notice tone="warning" icon={Scissors} action={usesHostedRelay && <BlockedActions />}>
              {usesHostedRelay ? `${RESPONSE_TEXT.truncated(formatBytes(shown.size))} ${RESPONSE_TEXT.truncatedRelayed}` : RESPONSE_TEXT.truncated(formatBytes(shown.size))}
            </Notice>
          )}

          {isOpen && arriving && (
            <Notice tone="muted" icon={Loader2} action={onCancel && <Button size="sm" variant="outline" onClick={onCancel}>{REQUEST_BAR_TEXT.cancel}</Button>}>
              {RESPONSE_TEXT.receiving({ size: formatBytes(arriving.size), count: lineCount(arriving.body) })}
            </Notice>
          )}

          {isOpen && hasResult && shown.incomplete && (
            <Notice tone="destructive" icon={Scissors} action={!past && onRetry && <Button size="sm" onClick={() => onRetry()}>{RESPONSE_TEXT.retry}</Button>}>
              {`${incompleteTextOf(shown)} ${RESPONSE_TEXT.incompleteSaved}`}
            </Notice>
          )}

          {isOpen && <UnresolvedNotice response={shown} tabId={tabId} />}

          {isOpen && !past && <ResponseHint response={shown} tabId={tabId} />}

          {showsBody && isLarge && view !== 'table' && formatted.status !== FORMAT_DONE && (
            <LargeBodyNotice size={formatBytes(shown.size)} canFormat={canFormat} formatted={formatted} onFormat={format} />
          )}

          {showsBody && views.length > 1 && (
            <Toolbar className={STACKED_TOOLBAR}>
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

          {showsBody && lines && (
            <Notice tone={lines.skipped.length > 0 ? 'warning' : 'muted'} icon={FileText}>
              {lines.skipped.length > 0 ? RESPONSE_TEXT.linesSkipped({ count: lines.skipped.length, first: formatNumber(lines.skipped[0]) }) : RESPONSE_TEXT.lines}
            </Notice>
          )}

          {showsBody && unreadKind && (
            <Notice tone="warning" icon={FileText}>{RESPONSE_TEXT.viewAsFailed(RESPONSE_TEXT.viewAsKinds[unreadKind])}</Notice>
          )}

          {hasFilterBar && (
            <FilterBar
              path={filterPath}
              onPathChange={(path) => setFilterPath(treeView, path)}
              error={filter.error}
              className={!isFilterShown && filterPath === '' ? '[@media(max-height:700px)]:hidden' : undefined}
            />
          )}

          {searchOpen && canSearch && (
            <SearchBar
              query={query}
              onQueryChange={setQuery}
              index={activeMatch}
              count={matches.length}
              capped={matches.length >= MAX_MATCHES}
              isCounting={isCounting}
              onStep={stepMatch}
              onClose={closeSearch}
            />
          )}

          {isOpen && (
            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden [overflow-wrap:anywhere]">
              <ProtocolBody response={shown} isLoading={loading && !arriving} isBodyShown={activeTab === TAB_BODY}>
                <ResponseContent
                  activeTab={activeTab}
                  tabId={tabId}
                  shown={shown}
                  past={past}
                  loading={loading && !arriving}
                  calls={calls}
                  historyEntry={historyEntry}
                  tests={tests}
                  showsTests={showsTests}
                  hasRequest={hasRequest}
                  sentView={sentView}
                  hasTimeline={hasTimeline}
                  headers={headers}
                  cookies={cookies}
                  body={bodyProps}
                  onExportCalls={onExportCalls}
                  onShowCall={onReadKept ? showCallResponse : null}
                  onSaveSent={onSaveSent}
                  onExplain={onExplain}
                  onTrust={onTrust}
                  onRetry={onRetry}
                  onCancel={onCancel}
                />
              </ProtocolBody>
            </div>
          )}
        </Tabs>
      </section>
      {historyMenu && (
        <ContextMenu position={historyMenu} title={HISTORY_TEXT.menu} items={historyMenuItems(choices, past, Boolean(response), choose, onExportHar && (() => onExportHar(history)), onForgetKept, onRemoveHistory && historyEntry ? () => onRemoveHistory(historyEntry.id) : null, comparison && { isLatestShown: comparison.isLatestShown, onSelect: startCompare })} onClose={() => setHistoryMenu(null)} />
      )}
      {comparing && (
        <Suspense fallback={null}>
          <ResponseCompareDialog earlier={comparing.earlier} latest={comparing.latest} onClose={() => setComparing(null)} />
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
