import { Notice } from "../ui/panel"
import { BlockedActions, DesktopAppLink } from "./ErrorActions"
import { BLOCKED_ERROR, UNAVAILABLE_ERROR, blockedHint } from "../../lib/response/responseError"

export function BlockedNotice({ message, ...props }) {
  return (
    <Notice tone="destructive" role="alert" action={<BlockedActions />} {...props}>
      {message}
      <span className="mt-1 block text-muted-foreground">{blockedHint()}</span>
    </Notice>
  )
}

export function FailureNotice({ failure }) {
  if (failure.kind === BLOCKED_ERROR) return <BlockedNotice message={failure.error} />
  const action = failure.kind === UNAVAILABLE_ERROR ? <DesktopAppLink /> : undefined
  return <Notice tone="destructive" role="alert" action={action}>{failure.error}</Notice>
}
