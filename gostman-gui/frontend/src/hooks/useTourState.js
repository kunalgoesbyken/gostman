import { useSyncExternalStore } from "react"
import { useIsCompactViewport } from "./useCompactViewport"
import { useIsDialogOpen } from "./useIsDialogOpen"
import { SEND_STEP, TOUR_FINISHED, TOUR_STEP_IDS, shownTourStep, useTourStore } from "../lib/features/tour"
import { useIsBasicInterface, usePreferences } from "../lib/appearance/preferences"
import { useAppStore } from "../store/appStore"
import { hasOpenDialog, subscribeToWindows } from "../lib/shell/windowLayers"

const SEND_INDEX = TOUR_STEP_IDS.indexOf(SEND_STEP)

function useTourTrigger() {
  const hasHistory = useAppStore((s) => s.requestHistory.length > 0)
  const hasRequests = useAppStore((s) => s.requests.length > 0)
  const hydrated = useAppStore((s) => s.hydrated)
  const isWelcomeDismissed = useAppStore((s) => s.welcomeDismissed)
  return hydrated && !isWelcomeDismissed && (hasHistory || hasRequests)
}

export function useTourState() {
  const { tourStep } = usePreferences()
  const isReplaying = useTourStore((s) => s.isReplaying)
  const isBasic = useIsBasicInterface()
  const isTriggered = useTourTrigger()
  const isCompact = useIsCompactViewport()
  const hasSent = useAppStore((s) => s.requestHistory.length > 0)
  const isDialogOpen = useIsDialogOpen()
  const isWindowOpen = useSyncExternalStore(subscribeToWindows, hasOpenDialog, () => false)
  const resumeStep = Math.max(tourStep, hasSent ? SEND_INDEX + 1 : SEND_INDEX)
  const isFirstRunTour = !isCompact && isTriggered && shownTourStep(resumeStep, isBasic) < TOUR_FINISHED
  const isActive = isReplaying || isFirstRunTour
  return { isActive, isShown: isActive && !isDialogOpen && !isWindowOpen, isReplaying, isBasic, hasSent, resumeStep }
}
