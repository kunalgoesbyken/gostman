import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, ChevronUp, Copy, FileSpreadsheet, Filter, Scissors, X } from 'lucide-react'
import { VALUE_CLASSES } from './JsonTree'
import { Dialog, DialogBody, DialogHeader, DialogTitle } from '../ui/dialog'
import { IconButton } from '../ui/button'
import { Input } from '../ui/input'
import { Notice, Toolbar } from '../ui/panel'
import { Select } from '../ui/select'
import { SkeletonLines } from '../ui/skeleton'
import { LIST_ROW_HEIGHT_PX, VirtualList, scrollIndexIntoView } from '../ui/VirtualList'
import { TextBody } from '../request/TextBody'
import { useClipboardCopy } from '../../hooks/useClipboardCopy'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { useStateFor } from '../../hooks/useStateFor'
import { formatNumber } from '../../lib/i18n/format'
import { CELL, CELL_CLIPPED, CELL_KIND_MASK, SORT_ASCENDING, SORT_DESCENDING } from '../../lib/json/jsonTable'
import { RESPONSE_TEXT } from '../../lib/response/responseText'
import { cn } from '../../lib/utils'

const TEXT = RESPONSE_TEXT.table

const HEADER_HEIGHT_PX = 28
const COLUMN_WIDTH_PX = 176
const FILTER_DEBOUNCE_MS = 200
const HEADER_ROW = -1
const NO_ITEMS = []
const PATH_SEPARATOR = ' › '

const KIND_CLASSES = ['text-muted-foreground', VALUE_CLASSES.null, VALUE_CLASSES.string, VALUE_CLASSES.number, VALUE_CLASSES.boolean, VALUE_CLASSES.other]

const CELL_CLASS = 'flex shrink-0 items-center border-e border-border px-3 outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring'

const nameOf = (key) => (key === '' ? '""' : key)

const pathLabel = (list) => (list.path.length === 0 ? TEXT.topLevel : list.path.map(nameOf).join(PATH_SEPARATOR))

const nextSort = (sort, column) => {
  if (sort?.column !== column) return { column, direction: SORT_ASCENDING }
  return sort.direction === SORT_ASCENDING ? { column, direction: SORT_DESCENDING } : null
}

const ariaSort = (sort, column) => {
  if (sort?.column !== column) return undefined
  return sort.direction === SORT_ASCENDING ? 'ascending' : 'descending'
}

function useSettled({ inputs, load }, isReady) {
  const [settled, setSettled] = useState({ inputs: null, value: null, error: '' })

  useEffect(() => {
    if (!isReady) return undefined
    let isLive = true
    load().then(
      (value) => isLive && setSettled({ inputs, value, error: '' }),
      (error) => isLive && setSettled({ inputs, value: null, error: error.message }),
    )
    return () => {
      isLive = false
    }
  }, [inputs, load, isReady])

  return settled
}

function CellValue({ kind, text }) {
  if (kind === CELL.MISSING) {
    return (
      <>
        <span aria-hidden="true" className={KIND_CLASSES[kind]}>—</span>
        <span className="sr-only">{TEXT.missing}</span>
      </>
    )
  }
  if (kind === CELL.STRING && text === '') {
    return (
      <>
        <span aria-hidden="true" className={KIND_CLASSES[kind]}>""</span>
        <span className="sr-only">{TEXT.emptyText}</span>
      </>
    )
  }
  return <span dir="auto" className={cn('block min-w-0 truncate', KIND_CLASSES[kind])}>{text}</span>
}

const TableRow = memo(function TableRow({ model, row, position, activeColumn }) {
  const width = model.columns.length * COLUMN_WIDTH_PX
  return (
    <div role="row" aria-rowindex={position + 2} style={{ width, height: LIST_ROW_HEIGHT_PX }} className="flex border-b border-border">
      {model.columns.map((_, column) => {
        const at = row * model.columns.length + column
        const flags = model.kinds[at]
        const kind = flags & CELL_KIND_MASK
        const isOpenable = kind === CELL.NESTED || (flags & CELL_CLIPPED) !== 0
        return (
          <div
            key={column}
            role="gridcell"
            aria-colindex={column + 1}
            aria-haspopup={isOpenable ? 'dialog' : undefined}
            data-position={position}
            data-column={column}
            data-openable={isOpenable ? '' : undefined}
            tabIndex={column === activeColumn ? 0 : -1}
            title={isOpenable ? TEXT.openValue : kind === CELL.MISSING ? undefined : model.texts[at]}
            style={{ width: COLUMN_WIDTH_PX, height: LIST_ROW_HEIGHT_PX }}
            className={cn(CELL_CLASS, isOpenable && 'cursor-pointer hover:bg-muted/50')}
          >
            <CellValue kind={kind} text={model.texts[at]} />
          </div>
        )
      })}
    </div>
  )
})

function SortIcon({ direction }) {
  const Icon = direction === SORT_ASCENDING ? ChevronUp : ChevronDown
  return <Icon aria-hidden="true" className="ms-1 h-3.5 w-3.5 shrink-0" />
}

function Header({ columns, sort, activeColumn, isHeaderActive }) {
  return (
    <div role="row" aria-rowindex={1} style={{ width: columns.length * COLUMN_WIDTH_PX, height: HEADER_HEIGHT_PX }} className="sticky top-0 z-10 flex border-b border-border bg-background">
      {columns.map((key, column) => (
        <div
          key={column}
          role="columnheader"
          aria-colindex={column + 1}
          aria-sort={ariaSort(sort, column)}
          data-position={HEADER_ROW}
          data-column={column}
          tabIndex={isHeaderActive && column === activeColumn ? 0 : -1}
          title={key}
          style={{ width: COLUMN_WIDTH_PX, height: HEADER_HEIGHT_PX }}
          className={cn(CELL_CLASS, 'cursor-pointer select-none text-xs font-medium text-muted-foreground hover:text-foreground')}
        >
          <span dir="auto" className="min-w-0 truncate">{nameOf(key)}</span>
          {sort?.column === column && <SortIcon direction={sort.direction} />}
        </div>
      ))}
    </div>
  )
}

function CellDialog({ source, listIndex, model, row, column, onClose }) {
  const request = useMemo(() => ({ inputs: [source, listIndex, row, column], load: () => source.cell(listIndex, row, column) }), [source, listIndex, row, column])
  const settled = useSettled(request, true)
  const { copied, copy } = useClipboardCopy(settled.value ?? '')
  const title = TEXT.valueTitle({ column: nameOf(model.columns[column]), row: formatNumber(row + 1) })
  return (
    <Dialog label={title} size="md" onClose={onClose}>
      <DialogHeader onClose={onClose}>
        <DialogTitle>{title}</DialogTitle>
        <IconButton label={copied ? RESPONSE_TEXT.copied : RESPONSE_TEXT.copyValue} icon={copied ? Check : Copy} onClick={copy} disabled={settled.value === null} className="ms-auto" />
      </DialogHeader>
      <DialogBody className="max-h-[60vh] min-h-24 overflow-y-auto p-0">
        {settled.value === null ? <SkeletonLines label={TEXT.reading} lines={4} /> : <TextBody text={settled.value} />}
      </DialogBody>
    </Dialog>
  )
}

function CopyRowsButton({ source, listIndex, shown }) {
  const { copied, copy } = useClipboardCopy(() => source.sheet(listIndex, shown.sort, shown.query))
  return <IconButton label={copied ? TEXT.copied : TEXT.copyRows} icon={copied ? Check : FileSpreadsheet} onClick={copy} />
}

function ListSelect({ lists, listIndex, onListChange }) {
  if (lists.length < 2) return null
  return (
    <Select aria-label={TEXT.list} value={String(listIndex)} onChange={(event) => onListChange(Number(event.target.value))} className="w-auto max-w-full min-w-32">
      {lists.map((list, index) => <option key={index} value={index}>{TEXT.listChoice({ path: pathLabel(list), count: list.count, rows: formatNumber(list.count) })}</option>)}
    </Select>
  )
}

function Controls({ lists, listIndex, onListChange, query, onQueryChange, shown, total, source }) {
  return (
    <Toolbar className="h-auto min-h-10 flex-wrap gap-y-1 py-1.5">
      <ListSelect lists={lists} listIndex={listIndex} onListChange={onListChange} />
      <div className="relative flex min-w-32 flex-1 items-center">
        <Filter aria-hidden="true" className="pointer-events-none absolute start-2 h-3.5 w-3.5 text-muted-foreground" />
        <Input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={(event) => event.key === 'Escape' && query !== '' && (event.stopPropagation(), onQueryChange(''))}
          placeholder={TEXT.filterPlaceholder}
          aria-label={TEXT.filterLabel}
          spellCheck={false}
          className="ps-7"
        />
      </div>
      {query !== '' && <IconButton label={TEXT.clearFilter} icon={X} onClick={() => onQueryChange('')} />}
      <span role="status" className="whitespace-nowrap font-mono text-2xs text-muted-foreground">
        {TEXT.rows({ count: total, shown: formatNumber(shown.count), total: formatNumber(total) })}
      </span>
      <CopyRowsButton source={source} listIndex={listIndex} shown={shown} />
    </Toolbar>
  )
}

function GridBody({ source, listIndex, model, order, sort, onSort }) {
  const scrollRef = useRef(null)
  const wantsFocus = useRef(false)
  const [active, setActive] = useState({ position: HEADER_ROW, column: 0 })
  const [opened, setOpened] = useState(null)
  const count = order ? order.length : model.count
  const items = useMemo(() => (count === 0 ? NO_ITEMS : Array.from({ length: count }, (_, position) => ({ row: order ? order[position] : position, position }))), [order, count])
  const position = Math.min(active.position, count - 1)
  const column = Math.min(active.column, model.columns.length - 1)
  const isHeaderActive = position === HEADER_ROW

  useLayoutEffect(() => {
    scrollRef.current.scrollTop = 0
  }, [order])

  useLayoutEffect(() => {
    if (!wantsFocus.current) return
    wantsFocus.current = false
    scrollRef.current?.querySelector(`[data-position="${position}"][data-column="${column}"]`)?.focus()
  })

  const moveTo = (nextPosition, nextColumn) => {
    const clampedPosition = Math.max(HEADER_ROW, Math.min(nextPosition, count - 1))
    const clampedColumn = Math.max(0, Math.min(nextColumn, model.columns.length - 1))
    wantsFocus.current = true
    if (clampedPosition >= 0) scrollIndexIntoView(scrollRef.current, clampedPosition, LIST_ROW_HEIGHT_PX, HEADER_HEIGHT_PX)
    setActive({ position: clampedPosition, column: clampedColumn })
  }

  const activate = (cell) => {
    const cellPosition = Number(cell.dataset.position)
    const cellColumn = Number(cell.dataset.column)
    if (cellPosition === HEADER_ROW) onSort(cellColumn)
    else if (cell.dataset.openable !== undefined) setOpened({ row: items[cellPosition].row, column: cellColumn })
  }

  const handleKeyDown = (event) => {
    const cell = event.target.closest('[data-column]')
    if (!cell || event.altKey) return
    const page = Math.max(1, Math.floor(scrollRef.current.clientHeight / LIST_ROW_HEIGHT_PX) - 1)
    const last = model.columns.length - 1
    const keys = {
      ArrowRight: () => moveTo(position, column + 1),
      ArrowLeft: () => moveTo(position, column - 1),
      ArrowDown: () => moveTo(position + 1, column),
      ArrowUp: () => moveTo(position - 1, column),
      PageDown: () => moveTo(position + page, column),
      PageUp: () => moveTo(position - page, column),
      Home: () => (event.ctrlKey ? moveTo(HEADER_ROW, 0) : moveTo(position, 0)),
      End: () => (event.ctrlKey ? moveTo(count - 1, last) : moveTo(position, last)),
      Enter: () => activate(cell),
      ' ': () => activate(cell),
    }
    if (!Object.hasOwn(keys, event.key)) return
    event.preventDefault()
    keys[event.key]()
  }

  const handleClick = (event) => {
    const cell = event.target.closest('[data-column]')
    if (cell) activate(cell)
  }

  const handleFocus = (event) => {
    const cell = event.target.closest('[data-column]')
    if (cell) setActive({ position: Number(cell.dataset.position), column: Number(cell.dataset.column) })
  }

  const renderRow = (item) => <TableRow key={item.position} model={model} row={item.row} position={item.position} activeColumn={item.position === position ? column : -1} />

  return (
    <>
      <VirtualList
        items={items}
        rowHeight={LIST_ROW_HEIGHT_PX}
        renderRow={renderRow}
        scrollRef={scrollRef}
        pinnedIndex={position}
        header={<Header columns={model.columns} sort={sort} activeColumn={column} isHeaderActive={isHeaderActive} />}
        role="grid"
        aria-label={TEXT.label}
        aria-rowcount={count + 1}
        aria-colcount={model.columns.length}
        onKeyDown={handleKeyDown}
        onClick={handleClick}
        onFocus={handleFocus}
        dir="ltr"
        className={cn('min-h-0 overflow-auto font-mono text-xs', count > 0 && 'flex-1')}
      />
      {count === 0 && <p role="status" className="px-3 py-4 text-xs text-muted-foreground">{TEXT.noMatches}</p>}
      {opened && <CellDialog source={source} listIndex={listIndex} model={model} row={opened.row} column={opened.column} onClose={() => setOpened(null)} />}
    </>
  )
}

export const JsonTable = memo(function JsonTable({ response, table }) {
  const { source, lists } = table
  const [listIndex, setListIndex] = useStateFor([source, response], 0)
  const [sort, setSort] = useStateFor([source, response, listIndex], null)
  const [query, setQuery] = useStateFor([source, response, listIndex], '')
  const debouncedQuery = useDebouncedValue(query, FILTER_DEBOUNCE_MS, listIndex)
  const index = Math.min(listIndex, lists.length - 1)

  const openRequest = useMemo(() => ({ inputs: [source, index], load: () => source.open(index) }), [source, index])
  const loaded = useSettled(openRequest, lists.length > 0)
  const isLoaded = loaded.inputs?.[0] === source && loaded.inputs[1] === index
  const model = isLoaded ? loaded.value : null
  const isFiltering = query !== '' || sort !== null
  const orderRequest = useMemo(() => ({ inputs: [source, index, sort, debouncedQuery], load: () => source.order(index, sort, debouncedQuery) }), [source, index, sort, debouncedQuery])
  const ordering = useSettled(orderRequest, model !== null && isFiltering)
  const isOrdered = ordering.inputs?.[0] === source && ordering.inputs[1] === index
  const isCurrent = isFiltering && isOrdered
  const order = isCurrent ? ordering.value : null
  const shown = { count: order ? order.length : model?.count ?? 0, sort: isCurrent ? ordering.inputs[2] : null, query: isCurrent ? ordering.inputs[3] : '' }
  const onSort = useCallback((column) => setSort((current) => nextSort(current, column)), [setSort])

  if (isLoaded && loaded.error) {
    return (
      <>
        {lists.length > 1 && <Toolbar><ListSelect lists={lists} listIndex={index} onListChange={setListIndex} /></Toolbar>}
        <Notice tone="warning" icon={Scissors}>{TEXT.failed(loaded.error)}</Notice>
      </>
    )
  }
  if (!model) return <SkeletonLines label={TEXT.reading} lines={6} />

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Controls lists={lists} listIndex={index} onListChange={setListIndex} query={query} onQueryChange={setQuery} shown={shown} total={model.count} source={source} />
      {model.totalColumns > model.columns.length && <Notice tone="warning" icon={Scissors}>{TEXT.columnsCut({ shown: formatNumber(model.columns.length), total: formatNumber(model.totalColumns) })}</Notice>}
      {model.skipped > 0 && <Notice>{TEXT.skipped(model.skipped)}</Notice>}
      <GridBody key={index} source={source} listIndex={index} model={model} order={order} sort={sort} onSort={onSort} />
    </div>
  )
})
