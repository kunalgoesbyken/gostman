import { useSyncExternalStore } from "react"
import { COMPACT_VIEWPORT_QUERY, isCompactViewport } from "../lib/shell/layout"

export function subscribeToCompact(onChange) {
  const media = window.matchMedia(COMPACT_VIEWPORT_QUERY)
  media.addEventListener("change", onChange)
  return () => media.removeEventListener("change", onChange)
}

export const useIsCompactViewport = () => useSyncExternalStore(subscribeToCompact, isCompactViewport, () => false)
