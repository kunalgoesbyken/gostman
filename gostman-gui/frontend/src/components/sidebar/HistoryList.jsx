import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react"
import { CalendarDays, Clock, Download, Search } from "lucide-react"
import { Badge } from "../ui/badge"
import { Button, IconButton } from "../ui/button"
import { ContextMenu } from "../ui/ContextMenu"
import { EmptyState } from "../ui/emptyState"
import { SegmentedControl } from "../ui/segmented"
import { Select } from "../ui/select"
import { VirtualList, scrollIndexIntoView } from "../ui/VirtualList"
import { FeatureEmpty } from "../features/FeatureEmpty"
import { RowMenuButton, menuOpener, rowMenuItems } from "./HistoryRowMenu"
import { JournalList } from "../response/JournalList"
import { MethodTag } from "../request/MethodTag"
import { SearchField } from "./SearchField"
import { useDebouncedValue } from "../../hooks/useDebouncedValue"
import { useStableCallback } from "../../hooks/useStableCallback"
import { useToday } from "../../hooks/useToday"
import { PANE_SIDEBAR, focusPane } from "../../lib/shell/panes"
import { ORIENTATION, hasModifier, isFocusLost, moveFocus, tabStopOf, targetIndex } from "../../lib/tree/rovingFocus"
import { currentTargetOf } from "../../lib/tree/historyIdentity"
import { STATUS_CLASSES, totalCallsOf } from "../../lib/response/callHistory"
import { FULL_BY_COUNT, FULL_BY_SIZE, fullnessOf, historyBytes } from "../../lib/response/historyBudget"
import { ALL_FOLDERS, ALL_STATUSES, ALL_TAGS, RANGES, RANGE_ANY, filterHistory, groupByDate, journalView } from "../../lib/tree/historyFilter"
import { buildCollectionTree, listFolders } from "../../lib/tree/collectionTree"
import { collectTags } from "../../lib/request/tags"
import { formatBytes } from "../../lib/byteSize"
import { formatDate, formatDateTime, formatNumber } from "../../lib/i18n/format"
import { HISTORY_ENTRIES, HISTORY_VIEWS, HISTORY_VIEW_JOURNAL, updatePreferences, usePreferences } from "../../lib/appearance/preferences"
import { statusVariant } from "../../lib/response/response"
import { isRemoveKey, isUndoKey } from "../../lib/shell/shortcuts"
import { HISTORY_TEXT, SIDEBAR_TEXT } from "../../lib/tree/sidebarText"
import { TREE_TEXT } from "../../lib/tree/treeText"
import { useAppStore } from "../../store/appStore"
import { cn } from "../../lib/utils"
import { HIGHLIGHT, rowClass } from "../ui/interactive"

const MINUTE_MS = 60 * 1000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS
const WEEK_MS = 7 * DAY_MS
const JOURNAL_PAGE = 200
const SEARCH_DEBOUNCE_MS = 150
const ENTRY_KEYS = { selector: "[data-history-entry]", orientation: ORIENTATION.vertical }
const ROW_HEIGHT_PX = 28
const ROW_HEADER = "header"
const ROW_ENTRY = "entry"

const entrySelector = (id) => `[data-history-entry="${CSS.escape(id)}"]`

const SHORT_DATE = { month: "short", day: "numeric" }

const AGE_STEPS = [
  { below: HOUR_MS, unit: MINUTE_MS, key: "minutes" },
  { below: DAY_MS, unit: HOUR_MS, key: "hours" },
  { below: WEEK_MS, unit: DAY_MS, key: "days" },
]

function relativeTime(isoString) {
  const sentAt = new Date(isoString)
  const elapsed = Date.now() - sentAt.getTime()
  if (elapsed < MINUTE_MS) return { short: HISTORY_TEXT.sentAgo.now, spoken: HISTORY_TEXT.sentAgoSpoken.now }
  const step = AGE_STEPS.find(({ below }) => elapsed < below)
  if (!step) {
    const date = formatDate(sentAt)
    const short = sentAt.getFullYear() === new Date().getFullYear() ? formatDate(sentAt, SHORT_DATE) : date
    return { short, spoken: HISTORY_TEXT.sentAgoSpoken.date(date) }
  }
  const count = Math.floor(elapsed / step.unit)
  return { short: HISTORY_TEXT.sentAgo[step.key](count), spoken: HISTORY_TEXT.sentAgoSpoken[step.key](count) }
}

function SentAt({ timestamp }) {
  const { short, spoken } = relativeTime(timestamp)
  return (
    <span className="min-w-8 shrink-0 pe-1 text-end text-2xs tabular-nums">
      <span aria-hidden="true">{short}</span>
      <span className="sr-only">{spoken}</span>
    </span>
  )
}

function StatusMark({ entry }) {
  if (entry.statusCode > 0) return <Badge variant={statusVariant(entry)} className="px-1 py-0 font-mono">{entry.statusCode}</Badge>
  if (entry.noResponse) return <Badge variant="serverError" className="px-1 py-0">{HISTORY_TEXT.noResponse}</Badge>
  return null
}

function CallCount({ count }) {
  if (count < 2) return null
  return (
    <span className="shrink-0 font-mono text-2xs tabular-nums">
      <span aria-hidden="true">×{count}</span>
      <span className="sr-only">{HISTORY_TEXT.callCount(count)}</span>
    </span>
  )
}

const HistoryRow = memo(function HistoryRow({ entry, isTabStop, isMenuOpen, focusRequest, onOpen, onDelete, onFocus, onOpenMenu, onCloseMenu }) {
  const buttonRef = useRef(null)
  const callCount = entry.calls.length
  const target = { id: entry.id, entry, callIndex: null }
  const openMenu = menuOpener(target, onOpenMenu)
  const removeOnKey = (event) => {
    if (!isRemoveKey(event) || event.repeat) return
    event.preventDefault()
    onDelete(target)
  }

  useLayoutEffect(() => {
    if (focusRequest) buttonRef.current.focus()
  }, [focusRequest])

  return (
    <div
      role="listitem"
      onContextMenu={openMenu}
      className={cn("group flex h-7 items-center pe-1.5 text-xs", isMenuOpen ? HIGHLIGHT : rowClass(false))}
    >
      <button
        ref={buttonRef}
        type="button"
        data-history-entry={entry.id}
        data-pane-entry
        tabIndex={isTabStop ? 0 : -1}
        onClick={() => onOpen(entry)}
        onFocus={() => onFocus(entry.id)}
        onKeyDown={removeOnKey}
        title={`${entry.url}\n${HISTORY_TEXT.sentOn(formatDateTime(new Date(entry.timestamp)))} · ${HISTORY_TEXT.callCount(callCount)}`}
        className="flex h-full min-w-0 flex-1 items-center gap-1.5 ps-3 text-start"
      >
        <MethodTag compact method={entry.method} className="w-10" />
        <span className="min-w-0 flex-1 truncate">{entry.url}</span>
        <StatusMark entry={entry} />
        <CallCount count={callCount} />
        <SentAt timestamp={entry.timestamp} />
      </button>
      <RowMenuButton name={entry.url} isOpen={isMenuOpen} onOpen={openMenu} onClose={onCloseMenu} />
    </div>
  )
})

const withHeaders = (groups) => groups.flatMap((group, index) => [
  ...(group.key ? [{ kind: ROW_HEADER, key: `header:${index}`, group: group.key }] : []),
  ...group.entries.map((entry) => ({ kind: ROW_ENTRY, key: entry.id, entry })),
])

function HeaderRow({ group }) {
  return <div role="listitem" className="flex h-7 items-end px-3 pb-1 text-2xs font-medium text-muted-foreground">{HISTORY_TEXT.groups[group]}</div>
}

function keptText(fullness, entries, limit, size) {
  if (fullness === FULL_BY_COUNT) return HISTORY_TEXT.fullByCount({ limit: formatNumber(limit) })
  if (fullness === FULL_BY_SIZE) return HISTORY_TEXT.fullBySize({ size: formatBytes(size) })
  return HISTORY_TEXT.kept({ count: formatNumber(entries.length), limit: formatNumber(limit) })
}

function HistoryKept({ entries, limit, onChangeLimit }) {
  const size = useMemo(() => historyBytes(entries), [entries])
  const fullness = fullnessOf(entries, limit, size)
  return (
    <div className="flex shrink-0 flex-col items-start gap-1 border-t border-border px-3 py-2 text-2xs text-muted-foreground">
      <p className={cn(fullness && "text-foreground")}>{keptText(fullness, entries, limit, size)}</p>
      {fullness === FULL_BY_COUNT && limit < HISTORY_ENTRIES.max && <Button variant="outline" size="sm" onClick={onChangeLimit}>{HISTORY_TEXT.changeLimit}</Button>}
    </div>
  )
}

const NO_FILTERS = { range: RANGE_ANY, folderId: ALL_FOLDERS, tag: ALL_TAGS, statusClass: ALL_STATUSES }

const FILTER_CLASS = "min-w-28 flex-1"

function HistoryFilters({ filters, onChange, folderOptions, tags, canGroup, isGrouped, onGroupedChange, view, onViewChange }) {
  const choose = (name) => (event) => onChange({ ...filters, [name]: event.target.value })
  return (
    <div className="flex flex-col gap-1.5 border-b border-border px-3 py-2">
      <div className="flex gap-1.5">
        <SegmentedControl
          stretch
          className="flex-1"
          label={HISTORY_TEXT.view}
          options={HISTORY_VIEWS.map((name) => ({ value: name, label: HISTORY_TEXT.views[name] }))}
          value={view}
          onChange={onViewChange}
        />
        {canGroup && <IconButton label={HISTORY_TEXT.groupByDate} icon={CalendarDays} variant="outline" aria-pressed={isGrouped} onClick={() => onGroupedChange(!isGrouped)} />}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <div className={FILTER_CLASS}>
          <Select value={filters.range} onChange={choose("range")} aria-label={HISTORY_TEXT.range}>
            {RANGES.map((range) => <option key={range} value={range}>{HISTORY_TEXT.ranges[range]}</option>)}
          </Select>
        </div>
        <div className={FILTER_CLASS}>
          <Select value={filters.statusClass} onChange={choose("statusClass")} aria-label={HISTORY_TEXT.status}>
            <option value={ALL_STATUSES}>{HISTORY_TEXT.allStatuses}</option>
            {STATUS_CLASSES.map((name) => <option key={name} value={name}>{HISTORY_TEXT.calls.classes[name]}</option>)}
          </Select>
        </div>
        {folderOptions.length > 0 && (
          <div className={FILTER_CLASS}>
            <Select value={filters.folderId} onChange={choose("folderId")} aria-label={HISTORY_TEXT.folder}>
              <option value={ALL_FOLDERS}>{HISTORY_TEXT.allFolders}</option>
              {folderOptions.map(({ folder, path }) => <option key={folder.id} value={folder.id}>{path.join(" / ")}</option>)}
            </Select>
          </div>
        )}
        {tags.length > 0 && (
          <div className={FILTER_CLASS}>
            <Select value={filters.tag} onChange={choose("tag")} aria-label={HISTORY_TEXT.tag}>
              <option value={ALL_TAGS}>{HISTORY_TEXT.allTags}</option>
              {tags.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
            </Select>
          </div>
        )}
      </div>
    </div>
  )
}

export const HistoryList = memo(function HistoryList({ entries, folders, actions }) {
  const [query, setQuery] = useState("")
  const [filters, setFilters] = useState(NO_FILTERS)
  const [isGrouped, setIsGrouped] = useState(true)
  const [focusedId, setFocusedId] = useState(null)
  const [focusRequest, setFocusRequest] = useState(null)
  const [menu, setMenu] = useState(null)
  const [journalLimit, setJournalLimit] = useState(JOURNAL_PAGE)
  const [pendingFocus, setPendingFocus] = useState(null)
  const listRef = useRef(null)
  const scrollRef = useRef(null)
  const restoreFocusRef = useRef(false)
  const { historyView, historyEntries } = usePreferences()
  const openPreferences = useAppStore((state) => state.openPreferencesDialog)
  const isJournal = historyView === HISTORY_VIEW_JOURNAL
  const searchedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS)
  const searched = useMemo(() => ({ query: searchedQuery, ...filters }), [searchedQuery, filters])

  const today = useToday()

  const journal = useMemo(() => (isJournal ? journalView(entries, searched, folders, today) : null), [isJournal, entries, searched, folders, today])
  const found = useMemo(() => (isJournal ? [] : filterHistory(entries, searched, folders, today)), [isJournal, entries, searched, folders, today])
  const shownDays = useMemo(() => (journal ? journal.days(journalLimit) : []), [journal, journalLimit])
  const shown = useMemo(() => (journal ? shownDays.flatMap((day) => day.rows) : found), [journal, shownDays, found])
  const foundCount = journal ? journal.count : found.length
  const rows = useMemo(() => {
    if (isJournal) return []
    return withHeaders(isGrouped ? groupByDate(found, today) : [{ key: "", entries: found }])
  }, [isJournal, found, isGrouped, today])
  const order = useMemo(() => (isJournal ? shown.map((item) => item.id) : rows.filter((row) => row.kind === ROW_ENTRY).map((row) => row.key)), [isJournal, shown, rows])
  const folderOptions = useMemo(() => listFolders(buildCollectionTree(folders, [])), [folders])
  const tags = useMemo(() => collectTags(entries), [entries])
  const totalCalls = useMemo(() => totalCallsOf(entries), [entries])

  const isSearching = searchedQuery.trim() !== "" || Object.entries(NO_FILTERS).some(([name, none]) => filters[name] !== none)
  const isEmptySearch = foundCount === 0 && isSearching
  const tabStop = tabStopOf(order, focusedId)
  const tabStopIndex = useMemo(() => rows.findIndex((row) => row.key === tabStop), [rows, tabStop])

  const menuTarget = useMemo(() => (menu ? currentTargetOf(entries, menu.target) : null), [menu, entries])

  const requestFocus = useStableCallback((id) => {
    const index = rows.findIndex((row) => row.key === id)
    if (index >= 0) scrollIndexIntoView(scrollRef.current, index, ROW_HEIGHT_PX)
    setFocusedId(id)
    setFocusRequest((current) => ({ id, count: (current?.count ?? 0) + 1 }))
  })

  const removeTarget = useStableCallback((stale) => {
    const target = currentTargetOf(entries, stale)
    if (!target) return
    const index = order.indexOf(target.id)
    if (index >= 0) setPendingFocus({ index })
    if (target.callIndex === null) actions.removeHistoryEntry(target.entry.id)
    else actions.removeHistoryCall(target.entry.id, target.callIndex)
  })

  const trackFocus = useCallback((id) => {
    setFocusedId(id)
    setFocusRequest((current) => (current?.id === id ? null : current))
  }, [])
  const openMenu = useCallback((target, position) => setMenu({ target, position }), [])
  const closeMenu = useCallback(() => setMenu(null), [])
  const clearFilters = () => {
    restoreFocusRef.current = true
    setQuery("")
    setFilters(NO_FILTERS)
  }

  const showMore = () => {
    setPendingFocus({ index: shown.length })
    setJournalLimit(journalLimit + JOURNAL_PAGE)
  }

  const focusAround = useStableCallback((index) => {
    if (!isJournal) {
      const id = order[Math.min(index, order.length - 1)]
      if (id !== undefined) requestFocus(id)
      else if (isFocusLost()) focusPane(PANE_SIDEBAR)
      return
    }
    const domRows = [...(listRef.current?.querySelectorAll(ENTRY_KEYS.selector) ?? [])]
    const row = domRows[Math.min(index, domRows.length - 1)]
    if (row) row.focus()
    else if (isFocusLost()) focusPane(PANE_SIDEBAR)
  })

  const restoreFocus = useStableCallback(() => {
    if (!isFocusLost()) return
    if (!isJournal && tabStop) requestFocus(tabStop)
    else focusPane(PANE_SIDEBAR)
  })

  useLayoutEffect(() => {
    if (pendingFocus !== null) focusAround(pendingFocus.index)
  }, [pendingFocus, focusAround])

  useLayoutEffect(() => {
    if (isEmptySearch || !restoreFocusRef.current) return
    restoreFocusRef.current = false
    restoreFocus()
  }, [isEmptySearch, restoreFocus])

  const enterResultsOnArrow = (event) => {
    if (event.key !== "ArrowDown" || !tabStop) return
    event.preventDefault()
    if (isJournal) listRef.current?.querySelector(entrySelector(tabStop))?.focus()
    else requestFocus(tabStop)
  }

  const undoOnKey = (event) => {
    if (isUndoKey(event) && actions.undoHistoryRemoval()) event.preventDefault()
  }

  const stepThroughRows = (event) => {
    if (hasModifier(event)) return
    const current = event.target.closest(ENTRY_KEYS.selector)?.getAttribute("data-history-entry")
    const index = order.indexOf(current)
    if (index < 0) return
    const next = targetIndex(event, index, order.length, ORIENTATION.vertical)
    if (next < 0) return
    event.preventDefault()
    if (next !== index) requestFocus(order[next])
  }

  const rowProps = {
    onOpen: actions.openHistoryEntry,
    onDelete: removeTarget,
    onFocus: trackFocus,
    onOpenMenu: openMenu,
    onCloseMenu: closeMenu,
  }

  const renderRow = (row) => {
    if (row.kind === ROW_HEADER) return <HeaderRow key={row.key} group={row.group} />
    return <HistoryRow key={row.key} entry={row.entry} isTabStop={row.key === tabStop} isMenuOpen={menuTarget?.id === row.key} focusRequest={focusRequest?.id === row.key ? focusRequest.count : 0} {...rowProps} />
  }

  const isVirtual = !isJournal && foundCount > 0

  return (
    <>
      <SearchField value={query} onChange={setQuery} onKeyDown={enterResultsOnArrow} placeholder={HISTORY_TEXT.search} />
      {entries.length > 0 && (
        <HistoryFilters
          filters={filters}
          onChange={setFilters}
          folderOptions={folderOptions}
          tags={tags}
          canGroup={!isJournal}
          isGrouped={isGrouped}
          onGroupedChange={setIsGrouped}
          view={historyView}
          onViewChange={(view) => updatePreferences({ historyView: view })}
        />
      )}
      {isJournal && isSearching && entries.length > 0 && (
        <p role="status" className="px-3 pb-1 text-2xs text-muted-foreground tabular-nums">
          {HISTORY_TEXT.journal.filtered({ shown: formatNumber(foundCount), total: formatNumber(totalCalls) })}
        </p>
      )}

      <div className={cn("min-h-0 flex-1", !isVirtual && "overflow-y-auto")}>
        {isEmptySearch && (
          <EmptyState
            icon={Search}
            title={TREE_TEXT.noResultsTitle}
            description={HISTORY_TEXT.noMatches}
            action={
              <Button size="sm" variant="outline" onClick={clearFilters}>
                {HISTORY_TEXT.calls.clearFilters}
              </Button>
            }
          />
        )}
        {foundCount === 0 && !isSearching && (
          <FeatureEmpty
            surface="history"
            icon={Clock}
            title={HISTORY_TEXT.emptyTitle}
            description={HISTORY_TEXT.emptyDescription}
          />
        )}
        {foundCount > 0 && isJournal && (
          <ul ref={listRef} aria-label={SIDEBAR_TEXT.history} onKeyDown={(event) => { undoOnKey(event); moveFocus(event, ENTRY_KEYS) }} className="py-1">
            <JournalList days={shownDays} tabStop={tabStop} menuId={menuTarget?.id} {...rowProps} />
          </ul>
        )}
        {isVirtual && (
          <VirtualList
            role="list"
            aria-label={SIDEBAR_TEXT.history}
            items={rows}
            rowHeight={ROW_HEIGHT_PX}
            renderRow={renderRow}
            scrollRef={scrollRef}
            pinnedIndex={tabStopIndex}
            onKeyDown={(event) => { undoOnKey(event); stepThroughRows(event) }}
            className="h-full py-1"
          />
        )}
        {isJournal && shown.length < foundCount && (
          <div className="flex flex-col items-center gap-1 px-3 pb-2">
            <p className="text-2xs text-muted-foreground">{HISTORY_TEXT.calls.shownRows({ shown: formatNumber(shown.length), total: formatNumber(foundCount) })}</p>
            <Button variant="ghost" size="sm" onClick={showMore}>{HISTORY_TEXT.showMore}</Button>
          </div>
        )}
      </div>

      {entries.length > 0 && <HistoryKept entries={entries} limit={historyEntries} onChangeLimit={openPreferences} />}
      {entries.length > 0 && (
        <div className="flex h-10 shrink-0 items-center gap-1 border-t border-border px-3">
          <Button variant="ghost" size="sm" onClick={actions.clearHistory}>{HISTORY_TEXT.clear}</Button>
          {isJournal && foundCount > 0 && (
            <Button variant="ghost" size="sm" className="ms-auto" onClick={() => actions.exportCalls(journal.rows(Infinity))}><Download />{HISTORY_TEXT.calls.exportCsv}</Button>
          )}
        </div>
      )}
      {menuTarget && <ContextMenu position={menu.position} title="" items={rowMenuItems(menuTarget, actions, removeTarget)} onClose={closeMenu} />}
    </>
  )
})
