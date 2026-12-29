import { useEffect } from "react"
import { retrySaves, selectUnsaved, useSaveHealth, warnOfUnsavedOnLeave } from "../lib/storage/saveHealth"
import { STATUS_BAR_TEXT as TEXT } from "../lib/shell/statusBarText"
import { useAppStore } from "../store/appStore"

export function useUnsavedReporting(backend) {
  useEffect(warnOfUnsavedOnLeave, [])
  useEffect(() => useSaveHealth.subscribe((state, previous) => {
    const isUnsaved = selectUnsaved(state)
    if (isUnsaved === selectUnsaved(previous)) return
    backend.setUnsavedWork?.(isUnsaved)
    if (isUnsaved) useAppStore.getState().showNotice(TEXT.saveFailedNotice, null, { label: TEXT.retrySave, run: retrySaves }, true)
  }), [backend])
}
