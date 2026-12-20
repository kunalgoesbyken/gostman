import { AlertTriangle } from "lucide-react"
import { AiButton } from "../ai/AiButton"
import { Badge } from "../ui/badge"
import { Button } from "../ui/button"
import { EmptyState } from "../ui/emptyState"
import { asSentence, lookup } from "../../lib/dataUtils"
import { RELAY_ERROR, TIMEOUT_ERROR, UNAVAILABLE_ERROR, errorBodyOf, errorHint, isBlocked, isCappedTimeout, unavailableBody } from "../../lib/response/responseError"
import { maxAttachmentBytes } from "../../lib/request/attachments"
import { BlockedActions, DesktopAppLink, RelayActions, SettingsAction } from "./ErrorActions"
import { formatBytes } from "../../lib/byteSize"
import { AI_TEXT } from "../../lib/ai/aiText"
import { RESPONSE_TEXT } from "../../lib/response/responseText"
import { breakdownTitle } from "../../lib/response/timeline"
import { SimulationMarker } from "../conditions/SimulationMarker"
import { ProxyMarker } from "../proxy/ProxySummary"
import { cn } from "../../lib/utils"
import { WORKSPACE_TEXT } from "../../lib/storage/workspaceText"
import { ERROR_TITLES, RESTRICTED_ERROR, statusVariant } from "../../lib/response/response"

const TIMING_VISIBILITY = 'max-md:hidden [html[data-response-layout=right]_&]:max-2xl:hidden'

function ErrorAction({ response, onExplain, onTrust, onRetry }) {
  if (response.error === RESTRICTED_ERROR && onTrust) return <Button size="sm" variant="outline" onClick={onTrust}>{WORKSPACE_TEXT.trust}</Button>
  if (isBlocked(response) || isCappedTimeout(response)) return <BlockedActions />
  if (response.error === TIMEOUT_ERROR) return <SettingsAction />
  if (response.error === UNAVAILABLE_ERROR) return <DesktopAppLink />
  if (response.error === RELAY_ERROR) return <RelayActions onRetry={onRetry} />
  return onExplain && <AiButton label={AI_TEXT.buttons.explainError} onClick={onExplain}>{AI_TEXT.buttons.explain}</AiButton>
}

const errorDescription = (response) => {
  const body = asSentence(unavailableBody(response, formatBytes(maxAttachmentBytes())) || errorBodyOf(response))
  const hint = errorHint(response)
  return hint ? `${body}\n\n${hint}` : body
}

export function ErrorBody({ response, onExplain, onTrust, onRetry }) {
  const title = lookup(ERROR_TITLES, response.error) || RESPONSE_TEXT.requestFailed
  return <EmptyState icon={AlertTriangle} title={title} description={errorDescription(response)} className="whitespace-pre-line" action={<ErrorAction response={response} onExplain={onExplain} onTrust={onTrust} onRetry={onRetry} />} />
}

export function StatusSummary({ response }) {
  if (response.error) {
    const label = response.error === RESTRICTED_ERROR ? RESPONSE_TEXT.error : lookup(ERROR_TITLES, response.error) || RESPONSE_TEXT.error
    return (
      <>
        <Badge variant="serverError">{label}</Badge>
        <SimulationMarker response={response} />
      </>
    )
  }
  const timing = `${RESPONSE_TEXT.milliseconds(response.durationMs)} · ${formatBytes(response.size)}`
  const detail = [timing, breakdownTitle(response.timeline)].filter(Boolean).join('\n\n')
  return (
    <>
      <Badge variant={statusVariant(response)} title={response.status} className="min-w-0 shrink font-mono">
        <span className="truncate">{response.status}</span>
      </Badge>
      <span title={detail} className={cn('min-w-0 truncate font-mono text-2xs text-muted-foreground', TIMING_VISIBILITY)}>{timing}</span>
      <SimulationMarker response={response} />
      <ProxyMarker response={response} />
    </>
  )
}
