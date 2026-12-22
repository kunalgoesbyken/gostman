import { useEffect, useState } from "react"
import { X } from "lucide-react"
import { Button } from "../ui/button"
import { SkeletonLines } from "../ui/skeleton"
import { useShortcutLabel } from "../../hooks/useShortcuts"
import { useAppStore } from "../../store/appStore"
import { formatNumber } from "../../lib/i18n/format"
import { RESPONSE_TEXT } from "../../lib/response/responseText"
import { REQUEST_BAR_TEXT } from "../../lib/request/requestBarText"
import { hintWithShortcut } from "../../lib/shell/shortcuts"

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)"
const TICK_MS = 100
const REDUCED_TICK_MS = 1000
const MS_PER_SECOND = 1000

const tickFor = () => (window.matchMedia(REDUCED_MOTION).matches ? REDUCED_TICK_MS : TICK_MS)

const elapsedText = (milliseconds, tick) => {
  const digits = tick < MS_PER_SECOND ? 1 : 0
  const seconds = Math.floor(milliseconds / tick) * tick / MS_PER_SECOND
  return RESPONSE_TEXT.elapsed(formatNumber(seconds, { minimumFractionDigits: digits, maximumFractionDigits: digits }))
}

function Elapsed({ since }) {
  const tick = tickFor()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), tick)
    return () => clearInterval(timer)
  }, [tick])
  return <span data-elapsed dir="ltr" aria-hidden="true" className="font-mono text-xs tabular-nums text-muted-foreground">{elapsedText(Math.max(0, now - since), tick)}</span>
}

export function SendingState({ tabId, onCancel }) {
  const since = useAppStore((state) => state.tabs.find((tab) => tab.id === tabId)?.pendingAt)
  const cancelShortcut = useShortcutLabel("cancelRequest")
  return (
    <div>
      <div className="flex items-center gap-3 px-3 pt-3">
        {since !== undefined && <Elapsed since={since} />}
        {onCancel && (
          <Button size="sm" variant="outline" title={hintWithShortcut(REQUEST_BAR_TEXT.cancel, cancelShortcut)} onClick={onCancel}>
            <X />
            {REQUEST_BAR_TEXT.cancel}
          </Button>
        )}
      </div>
      <SkeletonLines label={RESPONSE_TEXT.sending} lines={6} />
    </div>
  )
}
