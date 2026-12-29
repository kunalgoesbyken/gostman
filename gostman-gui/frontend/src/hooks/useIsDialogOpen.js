import { selectIsDialogOpen, useAppStore } from "../store/appStore"
import { useAiStore } from "../lib/ai/session"

export function useIsDialogOpen() {
  const isAiDialogOpen = useAiStore((s) => s.dialog !== null)
  const isDialogOpen = useAppStore(selectIsDialogOpen)
  return isDialogOpen || isAiDialogOpen
}
