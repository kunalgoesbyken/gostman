import { Play, Send, Square, Trash2, X } from "lucide-react"
import { Button } from "../ui/button"
import { Notice, SectionLabel, Toolbar } from "../ui/panel"
import { MessageLog } from "../realtime/MessageLog"
import { GRPC_STREAM_TEXT as TEXT } from "../../lib/grpc/grpcText"
import {
  STREAM_HALF_CLOSED, STREAM_IDLE, STREAM_OPEN, STREAM_OPENING, isStreamingMethod, selectGrpcStream, useGrpcStreamStore,
} from "../../lib/grpc/grpcSessions"

const STATUS_WORDS = {
  [STREAM_IDLE]: () => TEXT.statuses.idle,
  [STREAM_OPENING]: () => TEXT.statuses.opening,
  [STREAM_OPEN]: () => TEXT.statuses.open,
  [STREAM_HALF_CLOSED]: () => TEXT.statuses.halfClosed,
}

const pairLine = ({ key, value }) => `${key}: ${value}`

function MetadataBlock({ label, pairs }) {
  return (
    <div className="min-w-0 flex-1">
      <SectionLabel>{label}</SectionLabel>
      <pre dir="ltr" className="mt-1 max-h-24 overflow-auto font-mono text-2xs text-muted-foreground">
        {pairs.length > 0 ? pairs.map(pairLine).join("\n") : TEXT.none}
      </pre>
    </div>
  )
}

function FinalStatus({ session }) {
  const { outcome, headers, trailers } = session
  if (!outcome && headers.length === 0) return null
  return (
    <div className="flex shrink-0 flex-wrap gap-x-4 gap-y-2 border-t border-border px-3 py-2">
      <MetadataBlock label={TEXT.responseHeaders} pairs={headers} />
      {outcome && <MetadataBlock label={TEXT.trailers} pairs={trailers} />}
      {outcome && (
        <div className="min-w-0 flex-1">
          <SectionLabel>{TEXT.finalStatus}</SectionLabel>
          <p dir="ltr" className="mt-1 font-mono text-2xs text-muted-foreground">
            {outcome.code} {outcome.name}{outcome.message ? `: ${outcome.message}` : ""}
          </p>
          <p className="font-mono text-2xs text-muted-foreground">{TEXT.messageCount(outcome.messages)}</p>
        </div>
      )}
    </div>
  )
}

function LiveControls({ tabId, session, method, streams }) {
  const { status } = session
  const isIdle = status === STREAM_IDLE
  const canSend = status === STREAM_OPEN && method.clientStreaming
  return (
    <Toolbar>
      <SectionLabel>{TEXT.title}</SectionLabel>
      <span className="text-xs text-muted-foreground">{STATUS_WORDS[status]()}</span>
      <div className="ms-auto flex items-center gap-1">
        {isIdle && <Button variant="outline" size="sm" onClick={() => streams.open(tabId)}><Play />{TEXT.open}</Button>}
        {!isIdle && method.clientStreaming && (
          <Button variant="outline" size="sm" disabled={!canSend} title={TEXT.sendTitle} onClick={() => streams.send(tabId)}>
            <Send />{TEXT.send}
          </Button>
        )}
        {!isIdle && method.clientStreaming && (
          <Button variant="outline" size="sm" disabled={!canSend} title={TEXT.endStreamTitle} onClick={() => streams.endStream(tabId)}>
            <Square />{TEXT.endStream}
          </Button>
        )}
        {!isIdle && <Button variant="outline" size="sm" onClick={() => streams.cancel(tabId)}><X />{TEXT.cancel}</Button>}
        <Button variant="ghost" size="sm" disabled={session.entries.length === 0} onClick={() => streams.clearLog(tabId)}>
          <Trash2 />{TEXT.clear}
        </Button>
      </div>
    </Toolbar>
  )
}

export function GrpcLiveStream({ tabId, method, streams, transport }) {
  const session = useGrpcStreamStore(selectGrpcStream(tabId))
  if (!isStreamingMethod(method)) return null
  if (!streams.isSupported) return <Notice>{TEXT.desktopOnly}</Notice>
  if (transport) return <Notice>{TEXT.needsGrpc}</Notice>
  const hint = method.clientStreaming ? TEXT.clientHint : TEXT.serverHint
  return (
    <div className="flex max-h-[65%] min-h-72 shrink-0 flex-col border-t border-border">
      <LiveControls tabId={tabId} session={session} method={method} streams={streams} />
      <Notice>{hint} {TEXT.collectedNote}</Notice>
      <div className="flex min-h-28 flex-1 flex-col">
        <MessageLog entries={session.entries} dropped={session.dropped} emptyDescription={TEXT.emptyDescription} />
      </div>
      <FinalStatus session={session} />
    </div>
  )
}
