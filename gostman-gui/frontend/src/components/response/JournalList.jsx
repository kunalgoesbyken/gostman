import { CallStatus } from "./CallStatus"
import { MethodTag } from "../request/MethodTag"
import { RowMenuButton, menuOpener } from "../sidebar/HistoryRowMenu"
import { callLabel, customNameOf, durationText, sizeText, statusText } from "../../lib/response/callDisplay"
import { timeOf } from "../../lib/response/callHistory"
import { sourceText } from "../../lib/response/responseHistory"
import { formatDate, formatTime } from "../../lib/i18n/format"
import { isRemoveKey } from "../../lib/shell/shortcuts"
import { HISTORY_TEXT } from "../../lib/tree/sidebarText"
import { cn } from "../../lib/utils"
import { HIGHLIGHT, rowClass } from "../ui/interactive"

const DAY_OPTIONS = { weekday: "short", day: "numeric", month: "short" }

const ADDRESS_TAIL = 14

function Address({ url }) {
  const split = Math.max(url.length - ADDRESS_TAIL, 0)
  return (
    <span className="flex min-w-0">
      <span className="sr-only">{url}</span>
      <span aria-hidden="true" className="min-w-0 truncate">{url.slice(0, split)}</span>
      <span aria-hidden="true" className="shrink-0 whitespace-pre">{url.slice(split)}</span>
    </span>
  )
}

function JournalRow({ row, isTabStop, isMenuOpen, onOpen, onDelete, onFocus, onOpenMenu, onCloseMenu }) {
  const { entry, call } = row
  const name = customNameOf(entry)
  const target = { id: row.id, entry, callIndex: row.index }
  const openMenu = menuOpener(target, onOpenMenu)
  const removeOnKey = (event) => {
    if (!isRemoveKey(event) || event.repeat) return
    event.preventDefault()
    onDelete(target)
  }

  return (
    <li
      onContextMenu={openMenu}
      className={cn("group flex h-12 items-center pe-1.5 text-xs", isMenuOpen ? HIGHLIGHT : rowClass(false))}
    >
      <button
        type="button"
        data-history-entry={row.id}
        data-pane-entry
        tabIndex={isTabStop ? 0 : -1}
        onClick={() => onOpen(entry, call)}
        onFocus={() => onFocus(row.id)}
        onKeyDown={removeOnKey}
        title={`${name ? `${name}\n` : ""}${entry.url}\n${callLabel(call)}`}
        className="grid h-full min-w-0 flex-1 grid-cols-[4.75rem_minmax(0,1fr)] content-center items-baseline gap-x-2 gap-y-1 ps-3 text-start"
      >
        <span className="whitespace-nowrap font-mono text-2xs tabular-nums">{formatTime(new Date(timeOf(call)))}</span>
        <Address url={entry.url} />
        <MethodTag compact method={entry.method} className="justify-self-start" />
        <span className="flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap font-mono text-2xs tabular-nums">
          <CallStatus call={call} title={statusText(call)} className={call.statusCode > 0 ? "shrink-0" : "inline-block min-w-0 truncate"} />
          {call.durationMs !== null && <span className="shrink-0">{durationText(call.durationMs)}</span>}
          {call.size !== null && <span className="min-w-0 truncate">{sizeText(call.size)}</span>}
          {call.source && <span className="min-w-0 truncate font-sans">{sourceText(call.source)}</span>}
          {name && <span className="min-w-0 truncate font-sans text-muted-foreground">{name}</span>}
        </span>
      </button>
      <RowMenuButton name={entry.url} isOpen={isMenuOpen} onOpen={openMenu} onClose={onCloseMenu} />
    </li>
  )
}

function dayTitle(day) {
  const date = formatDate(new Date(day.day), DAY_OPTIONS)
  return day.relative ? HISTORY_TEXT.journal.dayWithRelative({ relative: HISTORY_TEXT.groups[day.relative], date }) : date
}

export function JournalList({ days, tabStop, menuId, onOpen, onDelete, onFocus, onOpenMenu, onCloseMenu }) {
  return days.map((day) => (
    <li key={day.day}>
      <h3 className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-border bg-background px-3 py-1 text-2xs font-medium text-muted-foreground">
        <span className="truncate">{dayTitle(day)}</span>
        <span className="shrink-0 tabular-nums">{HISTORY_TEXT.callCount(day.count)}</span>
      </h3>
      <ul>
        {day.rows.map((row) => (
          <JournalRow
            key={row.id}
            row={row}
            isTabStop={row.id === tabStop}
            isMenuOpen={menuId === row.id}
            onOpen={onOpen}
            onDelete={onDelete}
            onFocus={onFocus}
            onOpenMenu={onOpenMenu}
            onCloseMenu={onCloseMenu}
          />
        ))}
      </ul>
    </li>
  ))
}
