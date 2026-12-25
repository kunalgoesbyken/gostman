import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, Scissors } from 'lucide-react'
import { Notice } from '../ui/panel'
import { VirtualList, scrollIndexIntoView } from '../ui/VirtualList'
import { ROW_CLOSE, ROW_EMPTY, ROW_OPEN, treeRows, valueKind, valueText } from '../../lib/json/jsonTree'
import { isExpandedIn, noteToggle } from '../../lib/json/jsonTreeView'
import { RESPONSE_TEXT } from '../../lib/response/responseText'
import { useStateFor } from '../../hooks/useStateFor'
import { cn } from '../../lib/utils'

const ROW_HEIGHT_PX = 20
const INDENT_PX = 16
const VALUE_CLIP_CHARS = 2000
const TITLE_MIN_CHARS = 60

export const VALUE_CLASSES = {
  null: 'text-syntax-null',
  string: 'text-syntax-string',
  boolean: 'text-syntax-boolean',
  number: 'text-syntax-number',
  other: 'text-foreground',
}

const brackets = (isList) => (isList ? ['[', ']'] : ['{', '}'])

const rowsOf = (data, epoch) => treeRows(data, (path, level) => isExpandedIn(epoch, path, level))

const nextOpen = (rows, from, step) => {
  for (let index = from; index >= 0 && index < rows.length; index += step) {
    if (rows[index].type === ROW_OPEN) return index
  }
  return -1
}

function Label({ field }) {
  return field === undefined ? null : <span className="me-1.5 text-syntax-key">{field === '' ? '""' : field}:</span>
}

function Punctuation({ children }) {
  return <span className="font-normal text-muted-foreground">{children}</span>
}

function Value({ value }) {
  const text = valueText(value)
  const clipped = text.length > VALUE_CLIP_CHARS ? `${text.slice(0, VALUE_CLIP_CHARS)}…` : text
  return (
    <span className={cn('min-w-0 truncate', VALUE_CLASSES[valueKind(value)])} title={text.length > TITLE_MIN_CHARS ? clipped : undefined}>
      {clipped}
    </span>
  )
}

function Expander({ entry, isActive, onToggle, onKeyDown }) {
  const Icon = entry.isOpen ? ChevronDown : ChevronRight
  return (
    <button
      type="button"
      data-row={entry.index}
      tabIndex={isActive ? 0 : -1}
      aria-label={entry.isOpen ? RESPONSE_TEXT.tree.collapseNode : RESPONSE_TEXT.tree.expandNode}
      aria-expanded={entry.isOpen}
      onClick={() => onToggle(entry)}
      onKeyDown={(event) => onKeyDown(event, entry)}
      className="me-0.5 flex h-4 w-3.5 shrink-0 items-center justify-center rounded-sm text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
    >
      <Icon aria-hidden="true" className="h-3.5 w-3.5" />
    </button>
  )
}

function RowContent({ entry, isActive, onToggle, onKeyDown }) {
  const [open, close] = brackets(entry.isList)
  const comma = entry.isLast ? null : <Punctuation>,</Punctuation>
  if (entry.type === ROW_OPEN) {
    return (
      <>
        <Expander entry={entry} isActive={isActive} onToggle={onToggle} onKeyDown={onKeyDown} />
        <Label field={entry.field} />
        <Punctuation>{open}</Punctuation>
        {!entry.isOpen && <><Punctuation>...</Punctuation><Punctuation>{close}</Punctuation>{comma}</>}
      </>
    )
  }
  if (entry.type === ROW_CLOSE) return <><span className="w-4 shrink-0" /><Punctuation>{close}</Punctuation>{comma}</>
  if (entry.type === ROW_EMPTY) return <><span className="w-4 shrink-0" /><Label field={entry.field} /><Punctuation>{open}{close}</Punctuation>{comma}</>
  return <><span className="w-4 shrink-0" /><Label field={entry.field} /><Value value={entry.value} />{comma}</>
}

export const JsonTree = memo(function JsonTree({ data, epoch }) {
  const [focused, setFocused] = useState(0)
  const scrollRef = useRef(null)
  const wantsFocus = useRef(false)
  const initialTree = useMemo(() => rowsOf(data, epoch), [data, epoch])
  const [toggledTree, setToggledTree] = useStateFor([initialTree], null)
  const { rows, omitted } = toggledTree ?? initialTree
  const active = rows[focused]?.type === ROW_OPEN ? focused : Math.max(nextOpen(rows, 0, 1), 0)

  useLayoutEffect(() => {
    if (!wantsFocus.current) return
    wantsFocus.current = false
    scrollRef.current?.querySelector(`[data-row="${active}"]`)?.focus()
  })

  const toggle = useCallback((entry) => {
    noteToggle(epoch, entry.path, entry.level, !entry.isOpen)
    setToggledTree(rowsOf(data, epoch))
  }, [data, epoch, setToggledTree])

  const moveTo = (index) => {
    if (index < 0) return
    wantsFocus.current = true
    scrollIndexIntoView(scrollRef.current, index, ROW_HEIGHT_PX)
    setFocused(index)
  }

  const handleKeyDown = (event, entry) => {
    const keys = {
      ArrowRight: () => (entry.isOpen ? moveTo(nextOpen(rows, entry.index + 1, 1)) : toggle(entry)),
      ArrowLeft: () => (entry.isOpen ? toggle(entry) : moveTo(entry.parent)),
      ArrowDown: () => moveTo(nextOpen(rows, entry.index + 1, 1)),
      ArrowUp: () => moveTo(nextOpen(rows, entry.index - 1, -1)),
      Home: () => moveTo(nextOpen(rows, 0, 1)),
      End: () => moveTo(nextOpen(rows, rows.length - 1, -1)),
    }
    if (!Object.hasOwn(keys, event.key)) return
    event.preventDefault()
    keys[event.key]()
  }

  const renderRow = (entry) => (
    <div
      key={entry.index}
      role={entry.type === ROW_CLOSE ? 'presentation' : 'treeitem'}
      aria-level={entry.type === ROW_CLOSE ? undefined : entry.level + 1}
      aria-expanded={entry.type === ROW_OPEN ? entry.isOpen : undefined}
      style={{ height: ROW_HEIGHT_PX, paddingInlineStart: entry.level * INDENT_PX }}
      className="flex items-center whitespace-nowrap leading-5"
    >
      <RowContent entry={entry} isActive={entry.index === active} onToggle={toggle} onKeyDown={handleKeyDown} />
    </div>
  )

  return (
    <div dir="ltr" className="flex h-full min-h-0 flex-col">
      {omitted > 0 && (
        <Notice tone="warning" icon={Scissors}>
          {RESPONSE_TEXT.treeTrimmed(omitted)}
        </Notice>
      )}
      <VirtualList
        items={rows}
        rowHeight={ROW_HEIGHT_PX}
        renderRow={renderRow}
        scrollRef={scrollRef}
        pinnedIndex={active}
        role="tree"
        aria-label={RESPONSE_TEXT.tree.label}
        className="min-h-0 flex-1 px-3 py-2 font-mono text-xs"
      />
    </div>
  )
})
