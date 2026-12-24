import { memo, useEffect, useState, useSyncExternalStore } from "react"
import { Button } from "../ui/button"
import { SEND_STEP, TOUR_FINISHED, TOUR_STEP_IDS, endTourReplay, nextTourStep, shownTourStep, tourStepIdsFor, useTourStore } from "../../lib/features/tour"
import { TOUR_TEXT as TEXT } from "../../lib/features/tourText"
import { updatePreferences, useIsBasicInterface, usePreferences } from "../../lib/appearance/preferences"
import { useShortcutLabel } from "../../hooks/useShortcuts"
import { useAppStore } from "../../store/appStore"
import { EXAMPLE_VARIABLE } from "../../lib/variables/variableExample"
import { hasOpenDialog, subscribeToWindows } from "../../lib/shell/windowLayers"

const SEND_INDEX = TOUR_STEP_IDS.indexOf(SEND_STEP)

function useTourTrigger() {
  const hasHistory = useAppStore((s) => s.requestHistory.length > 0)
  const hasRequests = useAppStore((s) => s.requests.length > 0)
  const hydrated = useAppStore((s) => s.hydrated)
  const isWelcomeDismissed = useAppStore((s) => s.welcomeDismissed)
  return hydrated && !isWelcomeDismissed && (hasHistory || hasRequests)
}

export const TourCard = memo(function TourCard({ isHidden = false }) {
  const { tourStep } = usePreferences()
  const isReplaying = useTourStore((s) => s.isReplaying)
  const isBasic = useIsBasicInterface()
  const isTriggered = useTourTrigger()
  const hasSent = useAppStore((s) => s.requestHistory.length > 0)
  const paletteShortcut = useShortcutLabel("commandPalette")
  const isDialogShown = useSyncExternalStore(subscribeToWindows, hasOpenDialog, () => false)
  const [replayStep, setReplayStep] = useState(0)
  const step = shownTourStep(isReplaying ? replayStep : Math.max(tourStep, hasSent ? SEND_INDEX + 1 : SEND_INDEX), isBasic)
  const isShown = !isHidden && !isDialogShown && (isReplaying || (isTriggered && step < TOUR_FINISHED))

  const finish = () => {
    updatePreferences({ tourStep: TOUR_FINISHED })
    endTourReplay()
    setReplayStep(0)
  }

  const advance = () => {
    const next = nextTourStep(step, isBasic)
    if (next >= TOUR_FINISHED) finish()
    else if (isReplaying) setReplayStep(next)
    else updatePreferences({ tourStep: next })
  }

  useEffect(() => {
    if (!isShown) return undefined
    const skipOnEscape = (event) => {
      if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector("[role=dialog]:not([aria-modal=false]), [role=menu]")) finish()
    }
    window.addEventListener("keydown", skipOnEscape)
    return () => window.removeEventListener("keydown", skipOnEscape)
  }, [isShown])

  if (!isShown) return null
  const id = TOUR_STEP_IDS[step]
  const stepIds = tourStepIdsFor(isBasic, hasSent && !isReplaying)
  const body = id === "variables" ? TEXT.steps.variables.body({ example: EXAMPLE_VARIABLE }) : id === "explore" ? TEXT.steps.explore.body({ shortcut: paletteShortcut }) : TEXT.steps[id].body

  return (
    <section aria-label={TEXT.label} className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-0 border-t border-border bg-background px-3 py-1 text-xs">
      <p className="shrink-0 text-2xs text-muted-foreground">{TEXT.progress({ current: stepIds.indexOf(id) + 1, total: stepIds.length })}</p>
      <h2 className="min-w-0 flex-1 truncate text-sm font-semibold sm:flex-none">{TEXT.steps[id].title}</h2>
      <p className="order-last basis-full text-muted-foreground max-sm:line-clamp-2 sm:order-none sm:min-w-0 sm:flex-1 sm:basis-64">{body}</p>
      <div className="flex shrink-0 justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={finish}>{TEXT.skip}</Button>
        <Button size="sm" onClick={advance}>{nextTourStep(step, isBasic) >= TOUR_FINISHED ? TEXT.done : TEXT.next}</Button>
      </div>
    </section>
  )
})
