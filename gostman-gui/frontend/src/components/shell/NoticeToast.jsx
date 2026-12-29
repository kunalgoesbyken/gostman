import { memo, useEffect, useState } from "react"
import { X } from "lucide-react"
import { Button, IconButton } from "../ui/button"
import { useAppStore } from "../../store/appStore"
import { TREE_TEXT } from "../../lib/tree/treeText"

const NOTICE_MS = 8000
const ANOTHER_CLICK = 2

const once = (run) => (event) => {
  if (event.detail < ANOTHER_CLICK) run()
}

export const NoticeToast = memo(function NoticeToast() {
  const notice = useAppStore((s) => s.notice)
  const dismiss = useAppStore((s) => s.dismissNotice)
  const [heldId, setHeldId] = useState(null)
  const isHeld = Boolean(notice) && heldId === notice.id

  useEffect(() => {
    if (!notice || isHeld) return undefined
    const timer = setTimeout(dismiss, NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice, isHeld, dismiss])

  const hold = () => setHeldId(notice?.id ?? null)
  const release = () => setHeldId(null)

  const card = notice && (
    <div className="flex items-center gap-2 rounded-md border border-border bg-background py-1.5 ps-3 pe-1.5 text-xs text-foreground max-sm:absolute max-sm:inset-x-4 max-sm:bottom-4 sm:max-w-sm">
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{notice.message}</span>
      {notice.undo && <Button size="sm" variant="outline" onClick={once(notice.undo)}>{TREE_TEXT.undo}</Button>}
      {notice.action && <Button size="sm" variant="outline" onClick={once(() => { notice.action.run(); dismiss() })}>{notice.action.label}</Button>}
      <IconButton label={TREE_TEXT.dismiss} icon={X} size="icon-xs" onClick={dismiss} />
    </div>
  )

  return (
    <div className="max-sm:relative max-sm:z-40 max-sm:h-0" onMouseEnter={hold} onMouseLeave={release} onFocus={hold} onBlur={release}>
      <div role="status">{!notice?.isError && card}</div>
      {notice?.isError && <div role="alert">{card}</div>}
    </div>
  )
})
