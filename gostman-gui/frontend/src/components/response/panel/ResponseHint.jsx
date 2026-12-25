import { useMemo } from "react"
import { Info } from "lucide-react"
import { Button } from "../../ui/button"
import { Notice } from "../../ui/panel"
import { OpenAuthButton } from "../../auth/OpenAuthButton"
import { TAB_TIMELINE } from "./responseTabItems"
import { GRAPHQL_METHOD } from "../../../lib/request/request"
import { BODY_PANEL } from "../../../lib/request/requestSections"
import { HINT_AUTH, HINT_BODY, responseHint } from "../../../lib/response/responseHints"
import { RESPONSE_TEXT } from "../../../lib/response/responseText"
import { useAppStore } from "../../../store/appStore"

export function ResponseHint({ response, tabId }) {
  const hint = useMemo(() => responseHint(response), [response])
  const method = useAppStore((state) => state.tabs.find((tab) => tab.id === tabId)?.request.method)
  const openEditorPanel = useAppStore((state) => state.openEditorPanel)
  const showResponseTab = useAppStore((state) => state.showResponseTab)
  if (!hint) return null
  const canOpenBody = hint.action === HINT_BODY && method !== GRAPHQL_METHOD
  const actions = (
    <>
      {hint.action === HINT_AUTH && <OpenAuthButton tabId={tabId} label={RESPONSE_TEXT.openAuth} />}
      {canOpenBody && <Button size="sm" variant="outline" onClick={() => openEditorPanel(tabId, BODY_PANEL)}>{RESPONSE_TEXT.hints.openBody}</Button>}
      {hint.hasRedirects && <Button size="sm" variant="outline" onClick={() => showResponseTab(tabId, TAB_TIMELINE)}>{RESPONSE_TEXT.hints.showRedirects}</Button>}
    </>
  )
  return <Notice icon={Info} role="status" action={actions}>{hint.text}</Notice>
}
