import { memo, useLayoutEffect, useRef } from "react"
import { ArrowDown, ArrowUp, Check, Copy, Info, Radio, TriangleAlert } from "lucide-react"
import { IconButton } from "../ui/button"
import { EmptyState } from "../ui/emptyState"
import { Notice } from "../ui/panel"
import { useClipboardCopy } from "../../hooks/useClipboardCopy"
import { formatTime } from "../../lib/i18n/format"
import { SOCKET_TEXT } from "../../lib/realtime/socketText"
import { ENTRY_ERROR, ENTRY_INFO, ENTRY_RECEIVED, ENTRY_SENT, ENTRY_WARNING, LOG_LIMIT } from "../../lib/realtime/sessionLog"
import { cn } from "../../lib/utils"

const PINNED_DISTANCE_PX = 24
const TIME_FORMAT = { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }

const ENTRY_VIEWS = {
  [ENTRY_SENT]: { icon: ArrowUp, get label() { return SOCKET_TEXT.entries.sent }, tone: "text-info" },
  [ENTRY_RECEIVED]: { icon: ArrowDown, get label() { return SOCKET_TEXT.entries.received }, tone: "text-success" },
  [ENTRY_INFO]: { icon: Info, get label() { return SOCKET_TEXT.entries.info }, tone: "text-muted-foreground" },
  [ENTRY_WARNING]: { icon: TriangleAlert, get label() { return SOCKET_TEXT.entries.warning }, tone: "text-warning" },
  [ENTRY_ERROR]: { icon: TriangleAlert, get label() { return SOCKET_TEXT.entries.error }, tone: "text-destructive" },
}

function sizeNote(entry) {
  if (entry.byteCount !== undefined) return SOCKET_TEXT.binary(entry.byteCount)
  if (entry.fullLength !== undefined) return SOCKET_TEXT.truncated(entry.text.length, entry.fullLength)
  return ""
}

const entryNote = (entry) => [entry.label, sizeNote(entry)].filter(Boolean).join(" · ")

const LogEntry = memo(function LogEntry({ entry }) {
  const { icon: Icon, label, tone } = ENTRY_VIEWS[entry.kind]
  const note = entryNote(entry)
  const isMessage = entry.kind === ENTRY_SENT || entry.kind === ENTRY_RECEIVED
  const { copied, copy } = useClipboardCopy(entry.text)

  return (
    <li className="group grid grid-cols-[3.75rem_1rem_minmax(0,1fr)_1.5rem] items-start gap-2 border-b border-border px-3 py-1">
      <time className="font-mono text-2xs leading-6 text-muted-foreground">{formatTime(entry.time, TIME_FORMAT)}</time>
      <Icon aria-label={label} className={cn("mt-[5px] h-3.5 w-3.5", tone)} />
      <div className="min-w-0 py-0.5">
        {note && <p className="text-2xs leading-5 text-muted-foreground">{note}</p>}
        <pre dir="ltr" className={cn("whitespace-pre-wrap break-all font-mono text-xs leading-5", isMessage ? "text-foreground" : tone)}>{entry.text}</pre>
      </div>
      {isMessage && (
        <IconButton
          label={copied ? SOCKET_TEXT.copied : SOCKET_TEXT.copy}
          icon={copied ? Check : Copy}
          size="icon-xs"
          onClick={copy}
          className="opacity-0 focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
        />
      )}
    </li>
  )
})

export function MessageLog({ entries, dropped, emptyDescription }) {
  const logRef = useRef(null)
  const isPinned = useRef(true)

  useLayoutEffect(() => {
    const log = logRef.current
    if (isPinned.current) log.scrollTop = log.scrollHeight
  }, [entries])

  const trackPosition = (event) => {
    const log = event.currentTarget
    isPinned.current = log.scrollHeight - log.scrollTop - log.clientHeight <= PINNED_DISTANCE_PX
  }

  return (
    <div ref={logRef} onScroll={trackPosition} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
      {dropped > 0 && <Notice>{SOCKET_TEXT.dropped(dropped, LOG_LIMIT)}</Notice>}
      {entries.length === 0 && (
        <EmptyState icon={Radio} title={SOCKET_TEXT.emptyTitle} description={emptyDescription} />
      )}
      <ul aria-label={SOCKET_TEXT.log}>
        {entries.map((entry) => <LogEntry key={entry.id} entry={entry} />)}
      </ul>
    </div>
  )
}
