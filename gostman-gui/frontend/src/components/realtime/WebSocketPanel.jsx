import { useMemo } from "react"
import { Trash2 } from "lucide-react"
import { Button, IconButton } from "../ui/button"
import { Checkbox } from "../ui/checkbox"
import { Input } from "../ui/input"
import { Notice, Panel, Toolbar } from "../ui/panel"
import { ProxyBadge } from "../proxy/ProxySummary"
import { MessageLog } from "./MessageLog"
import { Select } from "../ui/select"
import { VariableInput, VariableTextarea } from "../variables/VariableInput"
import { shortcutLabel } from "../../lib/shell/platform"
import { protocolOf } from "../../lib/realtime/protocols"
import { readSavedMessages, removeMessage, saveMessage } from "../../lib/realtime/savedMessages"
import { SOCKET_TEXT } from "../../lib/realtime/socketText"
import { DesktopAppLink } from "../response/ErrorActions"
import { DIALOG_TEXT } from "../../lib/shell/dialogText"
import { useAppStore } from "../../store/appStore"
import {
  SOCKET_CONNECTING,
  SOCKET_IDLE,
  SOCKET_OPEN,
  SOCKET_WAITING,
  resolveSocketTarget,
  selectSession,
  useSocketStore,
} from "../../lib/realtime/socketSessions"
import { isTcpURL } from "../../lib/realtime/socketUrl"
import { isImeEvent } from "../../lib/shell/imeEvent"
import { cn } from "../../lib/utils"

const HANDSHAKE_FIELD = "flex min-w-[12rem] flex-1 items-center gap-2"
const HANDSHAKE_LABEL = "shrink-0 text-xs text-muted-foreground"

const STATUS_VIEWS = {
  [SOCKET_IDLE]: { get label() { return SOCKET_TEXT.statuses.idle } },
  [SOCKET_CONNECTING]: { get label() { return SOCKET_TEXT.statuses.connecting } },
  [SOCKET_OPEN]: { get label() { return SOCKET_TEXT.statuses.open } },
  [SOCKET_WAITING]: { get label() { return SOCKET_TEXT.statuses.waiting } },
}

const unsentNotice = (isTcp, isChecked) => {
  if (isTcp) return SOCKET_TEXT.unsentTcpHeaders
  return isChecked ? SOCKET_TEXT.unsentHeaders : SOCKET_TEXT.unsentTypedHeaders
}

function HandshakeBar({ request, disabled, onUpdateRequest }) {
  const options = request.options || {}
  const update = (patch) => onUpdateRequest({ options: { ...options, ...patch } })
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-3 py-2">
      <label className={HANDSHAKE_FIELD}>
        <span className={HANDSHAKE_LABEL}>{SOCKET_TEXT.socketIoPath}</span>
        <VariableInput
          placeholder={SOCKET_TEXT.socketIoPathPlaceholder}
          value={options.socketIoPath || ""}
          fileReads={false}
          disabled={disabled}
          className="font-mono"
          onChange={(event) => update({ socketIoPath: event.target.value })}
        />
      </label>
      <label className={cn(HANDSHAKE_FIELD, "flex-[3]")} title={SOCKET_TEXT.socketIoAuthNote}>
        <span className={HANDSHAKE_LABEL}>{SOCKET_TEXT.socketIoAuth}</span>
        <VariableInput
          placeholder={SOCKET_TEXT.socketIoAuthPlaceholder}
          value={options.socketIoAuth || ""}
          fileReads={false}
          disabled={disabled}
          className="font-mono"
          onChange={(event) => update({ socketIoAuth: event.target.value })}
        />
      </label>
    </div>
  )
}

function SubscribeBar({ tabId, session, isOpen, sockets }) {
  const submit = (event) => {
    event.preventDefault()
    sockets.subscribe(tabId)
  }
  return (
    <form onSubmit={submit} className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2">
      <Input
        aria-label={SOCKET_TEXT.filter}
        placeholder={SOCKET_TEXT.filter}
        value={session.filter}
        onChange={(event) => sockets.setFilter(tabId, event.target.value)}
      />
      <Button type="submit" size="sm" variant="outline" disabled={!isOpen || session.filter.trim() === ""}>{SOCKET_TEXT.subscribe}</Button>
    </form>
  )
}

function SavedMessages({ tabId, request, session, sockets, onUpdateRequest }) {
  const showPrompt = useAppStore((state) => state.showPrompt)
  const messages = useMemo(() => readSavedMessages(request.socketMessages), [request.socketMessages])
  const current = messages.find((message) => message.body === session.draft && message.target === session.draftTarget)
  const hasDraft = session.draft !== "" || session.draftTarget.trim() !== ""

  const choose = (name) => {
    const message = messages.find((entry) => entry.name === name)
    if (message) sockets.loadMessage(tabId, message)
  }

  const save = () => showPrompt(SOCKET_TEXT.saveTitle, SOCKET_TEXT.saveMessage, current?.name || "", "", (name) => {
    const trimmed = name?.trim()
    if (trimmed) onUpdateRequest({ socketMessages: saveMessage(request.socketMessages, { name: trimmed, body: session.draft, target: session.draftTarget }) })
  }, DIALOG_TEXT.save)

  const remove = () => onUpdateRequest({ socketMessages: removeMessage(request.socketMessages, current.name) })

  return (
    <>
      <Select
        aria-label={SOCKET_TEXT.saved}
        className="w-auto min-w-48 max-w-xs shrink-0"
        value={current?.name || ""}
        disabled={messages.length === 0}
        onChange={(event) => choose(event.target.value)}
      >
        <option value="">{messages.length === 0 ? SOCKET_TEXT.noSaved : SOCKET_TEXT.savedPlaceholder}</option>
        {messages.map((message) => <option key={message.name} value={message.name}>{message.name}</option>)}
      </Select>
      {current && <IconButton label={SOCKET_TEXT.remove} icon={Trash2} onClick={remove} />}
      <Button size="sm" variant="outline" disabled={!hasDraft} onClick={save}>{SOCKET_TEXT.save}</Button>
    </>
  )
}

export function WebSocketPanel({ tabId, request, variables, sockets, onUpdateRequest }) {
  const session = useSocketStore(selectSession(tabId))
  const { url, headers } = request
  const target = useMemo(() => resolveSocketTarget({ url, headers }, variables), [url, headers, variables])
  const typedUnsent = target.error ? [] : sockets.unsentHeaders(target.url, target.headers)
  const protocol = protocolOf({ ...request, url: target.url || request.url })
  const isTcp = isTcpURL(target.url || "")
  const status = STATUS_VIEWS[session.status]
  const isIdle = session.status === SOCKET_IDLE
  const isChecked = !isIdle && session.unsentHeaders != null
  const unsentHeaders = isChecked ? session.unsentHeaders : typedUnsent
  const unsentText = unsentNotice(isTcp, isChecked)
  const isOpen = session.status === SOCKET_OPEN
  const canSend = isOpen && (session.draft !== "" || (Boolean(protocol.targetLabel) && session.draftTarget.trim() !== ""))

  const handleComposerKey = (event) => {
    if (event.key !== "Enter" || (!event.ctrlKey && !event.metaKey) || isImeEvent(event)) return
    event.preventDefault()
    event.stopPropagation()
    sockets.sendMessage(tabId)
  }

  return (
    <Panel>
      <Toolbar className="max-sm:h-auto max-sm:min-h-10 max-sm:flex-wrap max-sm:py-1.5">
        <span className="flex shrink-0 items-center gap-2 text-xs text-foreground">
          {status.label}
        </span>
        <ProxyBadge proxy={session.proxy} />
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground max-sm:order-last max-sm:basis-full" title={target.url || target.error}>
          {target.url || target.error}
        </span>
        <Checkbox
          checked={session.autoReconnect}
          onChange={(event) => sockets.setAutoReconnect(tabId, event.target.checked)}
        >
          {SOCKET_TEXT.autoReconnect}
        </Checkbox>
      </Toolbar>

      {unsentHeaders.length > 0 && (
        <Notice>{unsentText(unsentHeaders)} {!isTcp && <DesktopAppLink inline />}</Notice>
      )}

      {protocol.hasHandshake && <HandshakeBar request={request} disabled={!isIdle} onUpdateRequest={onUpdateRequest} />}

      {protocol.canSubscribe && <SubscribeBar tabId={tabId} session={session} isOpen={isOpen} sockets={sockets} />}

      <MessageLog entries={session.entries} dropped={session.dropped} emptyDescription={SOCKET_TEXT.emptyDescription} />

      <div className="flex shrink-0 items-center gap-2 border-t border-border px-3 pt-3">
        {protocol.targetLabel && (
          <VariableInput
            aria-label={protocol.targetLabel}
            placeholder={protocol.targetLabel}
            value={session.draftTarget}
            fileReads={false}
            onChange={(event) => sockets.setDraftTarget(tabId, event.target.value)}
          />
        )}
        <SavedMessages
          tabId={tabId}
          request={request}
          session={session}
          sockets={sockets}
          onUpdateRequest={onUpdateRequest}
        />
      </div>

      <div className="flex shrink-0 items-stretch gap-2 p-3">
        <VariableTextarea
          value={session.draft}
          fileReads={false}
          onChange={(event) => sockets.setDraft(tabId, event.target.value)}
          onKeyDown={handleComposerKey}
          placeholder={isOpen ? SOCKET_TEXT.composer(shortcutLabel("Enter")) : SOCKET_TEXT.composerClosed}
          aria-label={SOCKET_TEXT.message}
          disabled={!isOpen}
          className="h-16 flex-1"
        />
        <div className="flex shrink-0 flex-col justify-between">
          <Button size="sm" disabled={!canSend} onClick={() => sockets.sendMessage(tabId)}>{SOCKET_TEXT.send}</Button>
          <Button variant="ghost" size="sm" disabled={session.entries.length === 0} onClick={() => sockets.clearLog(tabId)}>
            {SOCKET_TEXT.clear}
          </Button>
        </div>
      </div>
    </Panel>
  )
}
