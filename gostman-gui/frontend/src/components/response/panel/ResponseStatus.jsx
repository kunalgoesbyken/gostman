import { AlertTriangle, Ban } from "lucide-react"
import { AiButton } from "../../ai/AiButton"
import { Badge } from "../../ui/badge"
import { Button } from "../../ui/button"
import { EmptyState } from "../../ui/emptyState"
import { asSentence, lookup } from "../../../lib/dataUtils"
import { CANCELLED_ERROR, NETWORK_ERROR, RELAY_ERROR, SIGN_IN_ERROR, TIMEOUT_ERROR, UNAVAILABLE_ERROR, errorBodyOf, errorHint, isBlocked, isCappedTimeout, isCertificateFailure, unavailableBody } from "../../../lib/response/responseError"
import { maxAttachmentBytes } from "../../../lib/request/attachments"
import { OpenAuthButton } from "../../auth/OpenAuthButton"
import { BlockedActions, DesktopAppLink, RelayActions, SettingsAction } from "../ErrorActions"
import { formatBytes } from "../../../lib/byteSize"
import { AI_TEXT } from "../../../lib/ai/aiText"
import { RESPONSE_TEXT } from "../../../lib/response/responseText"
import { breakdownTitle } from "../../../lib/response/timeline"
import { SimulationMarker } from "../../conditions/SimulationMarker"
import { ProxyMarker } from "../../proxy/ProxySummary"
import { WORKSPACE_TEXT } from "../../../lib/storage/workspaceText"
import { ERROR_TITLES, RESTRICTED_ERROR, statusVariant } from "../../../lib/response/response"
import { EXECUTION_TEXT } from "../../../lib/run/executionText"
import { WEB_BACKEND_TEXT } from "../../../lib/backend/webBackendText"

const PLAIN_CANCEL_CODE = 'engineMessages.failure.cancelled'

const isPlainCancel = (failure) => failure.localized?.code === PLAIN_CANCEL_CODE || [WEB_BACKEND_TEXT.cancelled, EXECUTION_TEXT.cancelled].includes(failure.body)

const DURATION_VISIBILITY = 'hidden [@container_response-panel_(min-width:28rem)]:inline'
const SIZE_VISIBILITY = 'hidden [@container_response-panel_(min-width:32rem)]:inline'

function ErrorAction({ response, tabId, onExplain, onTrust, onRetry }) {
  if (response.error === SIGN_IN_ERROR) return <OpenAuthButton tabId={tabId} label={RESPONSE_TEXT.openAuth} />
  if (response.error === RESTRICTED_ERROR && onTrust) return <Button size="sm" variant="outline" onClick={onTrust}>{WORKSPACE_TEXT.trust}</Button>
  if (isBlocked(response) || isCappedTimeout(response)) return <BlockedActions />
  if (response.error === TIMEOUT_ERROR) return <SettingsAction />
  if (response.error === UNAVAILABLE_ERROR) return <DesktopAppLink />
  if (response.error === RELAY_ERROR) return <RelayActions onRetry={onRetry} />
  const explain = onExplain && <AiButton label={AI_TEXT.buttons.explainError} onClick={onExplain}>{AI_TEXT.buttons.explain}</AiButton>
  if (response.error !== NETWORK_ERROR || !onRetry) return explain
  return (
    <>
      <Button size="sm" onClick={() => onRetry()}>{RESPONSE_TEXT.retry}</Button>
      {isCertificateFailure(response) && <Button size="sm" variant="outline" onClick={() => onRetry({ insecureTLS: true })}>{RESPONSE_TEXT.retryWithoutVerification}</Button>}
      {explain}
    </>
  )
}

const errorDescription = (response) => {
  const body = asSentence(unavailableBody(response, formatBytes(maxAttachmentBytes())) || errorBodyOf(response))
  const hint = errorHint(response)
  return hint ? `${body}\n\n${hint}` : body
}

export function ErrorBody({ response, tabId, onExplain, onTrust, onRetry }) {
  const title = lookup(ERROR_TITLES, response.error) || RESPONSE_TEXT.requestFailed
  if (response.error === CANCELLED_ERROR) {
    return (
      <EmptyState
        icon={Ban}
        title={title}
        description={isPlainCancel(response) ? undefined : errorDescription(response)}
        className="whitespace-pre-line"
        action={onRetry && <Button size="sm" onClick={() => onRetry()}>{RESPONSE_TEXT.retry}</Button>}
      />
    )
  }
  return <EmptyState icon={AlertTriangle} title={title} description={errorDescription(response)} className="whitespace-pre-line" action={<ErrorAction response={response} tabId={tabId} onExplain={onExplain} onTrust={onTrust} onRetry={onRetry} />} />
}

export function StatusSummary({ response }) {
  if (response.error) {
    const label = response.error === RESTRICTED_ERROR ? RESPONSE_TEXT.error : lookup(ERROR_TITLES, response.error) || RESPONSE_TEXT.error
    return (
      <>
        <Badge variant={response.error === CANCELLED_ERROR ? "default" : "serverError"}>{label}</Badge>
        <SimulationMarker response={response} />
      </>
    )
  }
  const duration = RESPONSE_TEXT.milliseconds(response.durationMs)
  const size = formatBytes(response.size)
  const detail = [`${duration} · ${size}`, breakdownTitle(response.timeline)].filter(Boolean).join('\n\n')
  return (
    <>
      <Badge dir="ltr" variant={statusVariant(response)} title={`${response.status}\n${detail}`} className="min-w-0 shrink font-mono">
        <span className="truncate">{response.status}</span>
      </Badge>
      {response.incomplete && <Badge variant="serverError">{RESPONSE_TEXT.incompleteBadge}</Badge>}
      <span dir="ltr" title={detail} className="min-w-0 truncate font-mono text-2xs text-muted-foreground">
        <span className={DURATION_VISIBILITY}>{duration}</span>
        <span className={SIZE_VISIBILITY}> · {size}</span>
      </span>
      <SimulationMarker response={response} />
      <ProxyMarker response={response} />
    </>
  )
}
