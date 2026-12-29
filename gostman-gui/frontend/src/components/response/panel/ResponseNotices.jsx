import { FileX, Loader2, Scissors } from "lucide-react"
import { PastResponseNotice } from "./HistoryChoices"
import { ResponseHint } from "./ResponseHint"
import { BlockedActions } from "../ErrorActions"
import { Button } from "../../ui/button"
import { Notice } from "../../ui/panel"
import { UnresolvedNotice } from "../../variables/UnresolvedNotice"
import { useUsesHostedRelay } from "../../../lib/storage/relay"
import { formatBytes } from "../../../lib/byteSize"
import { lineCount } from "../../../lib/response/response"
import { incompleteTextOf } from "../../../lib/response/responseError"
import { RESPONSE_TEXT } from "../../../lib/response/responseText"
import { REQUEST_BAR_TEXT } from "../../../lib/request/requestBarText"

const HISTORY_TEXT = RESPONSE_TEXT.history

function TruncatedNotice({ shown }) {
  const usesHostedRelay = useUsesHostedRelay()
  const text = RESPONSE_TEXT.truncated(formatBytes(shown.size))
  return (
    <Notice tone="warning" icon={Scissors} action={usesHostedRelay && <BlockedActions />}>
      {usesHostedRelay ? `${text} ${RESPONSE_TEXT.truncatedRelayed}` : text}
    </Notice>
  )
}

function ArrivingNotice({ arriving, onCancel }) {
  return (
    <Notice tone="muted" icon={Loader2} action={onCancel && <Button size="sm" variant="outline" onClick={onCancel}>{REQUEST_BAR_TEXT.cancel}</Button>}>
      {RESPONSE_TEXT.receiving({ size: formatBytes(arriving.size), count: lineCount(arriving.body) })}
    </Notice>
  )
}

function IncompleteNotice({ shown, canRetry, onRetry }) {
  return (
    <Notice tone="destructive" icon={Scissors} action={canRetry && onRetry && <Button size="sm" onClick={() => onRetry()}>{RESPONSE_TEXT.retry}</Button>}>
      {`${incompleteTextOf(shown)} ${RESPONSE_TEXT.incompleteSaved}`}
    </Notice>
  )
}

export function ResponseNotices({ tabId, shown, hasResult, arriving, past, pastActions, onCancel, onRetry }) {
  return (
    <>
      {past && <PastResponseNotice past={past} {...pastActions} compare={past.response ? pastActions.compare : null} />}
      {past?.bodyOmitted && (
        <Notice tone="warning" icon={FileX}>{HISTORY_TEXT.bodyNotKept(formatBytes(past.response?.size ?? 0))}</Notice>
      )}
      {hasResult && shown.truncated && <TruncatedNotice shown={shown} />}
      {arriving && <ArrivingNotice arriving={arriving} onCancel={onCancel} />}
      {hasResult && shown.incomplete && <IncompleteNotice shown={shown} canRetry={!past} onRetry={onRetry} />}
      <UnresolvedNotice response={shown} tabId={tabId} />
      {!past && <ResponseHint response={shown} tabId={tabId} />}
    </>
  )
}
