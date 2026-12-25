import { BookmarkPlus, Download, ListPlus, MessageCircleQuestion, Maximize2, Minimize2 } from "lucide-react"
import { IconButton } from "../../ui/button"
import { isFailedResponse } from "../../../lib/ai/tasks"
import { AI_TEXT } from "../../../lib/ai/aiText"
import { RESPONSE_CHECKS_TEXT } from "../../../lib/request/checksText"
import { canSaveAsExample } from "../../../lib/request/examples"
import { canProposeChecks } from "../../../lib/response/responseChecks"
import { RESPONSE_TEXT } from "../../../lib/response/responseText"

export function ResponseActions({ shown, hasBody, isLive, docked, isFullscreen, onToggleFullscreen, onDownload, onExplain, onSaveExample, onAddChecks }) {
  return (
    <>
      {hasBody && isLive && onDownload && <IconButton label={RESPONSE_TEXT.downloadBody} icon={Download} onClick={onDownload} />}
      {onExplain && isFailedResponse(shown) && !shown.error && <IconButton label={AI_TEXT.buttons.explain} icon={MessageCircleQuestion} onClick={onExplain} />}
      {canSaveAsExample(shown) && isLive && onSaveExample && <IconButton label={RESPONSE_TEXT.saveExample} icon={BookmarkPlus} onClick={onSaveExample} />}
      {canProposeChecks(shown) && isLive && !docked && <IconButton label={RESPONSE_CHECKS_TEXT.button} icon={ListPlus} onClick={onAddChecks} />}
      <IconButton
        label={isFullscreen ? RESPONSE_TEXT.exitFullscreen : RESPONSE_TEXT.fullscreen}
        icon={isFullscreen ? Minimize2 : Maximize2}
        onClick={onToggleFullscreen}
      />
    </>
  )
}
