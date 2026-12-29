import { AlertTriangle } from "lucide-react"
import { cn } from "../../lib/utils"
import { retrySaves, selectFirstReason, selectUnsaved, useSaveHealth } from "../../lib/storage/saveHealth"
import { STATUS_BAR_TEXT as TEXT } from "../../lib/shell/statusBarText"
import { STATUS_ITEM_CLASS } from "./StatusItem"

export function SaveStatus() {
  const isUnsaved = useSaveHealth(selectUnsaved)
  const reason = useSaveHealth(selectFirstReason)
  if (!isUnsaved) return null
  return (
    <div role="status" className="flex h-full min-w-0 items-center text-warning">
      <span title={`${TEXT.notSavedHint} ${reason}`} className="inline-flex min-w-0 items-center gap-1.5 ps-2">
        <AlertTriangle aria-hidden="true" className="size-3 shrink-0" />
        <span className="max-w-[28rem] truncate max-sm:sr-only">{TEXT.notSaved(reason)}</span>
      </span>
      <button type="button" onClick={retrySaves} className={cn(STATUS_ITEM_CLASS, "text-warning")}>{TEXT.retrySave}</button>
    </div>
  )
}
