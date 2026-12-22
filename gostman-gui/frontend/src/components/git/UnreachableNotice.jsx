import { Button } from "../ui/button"
import { NoticeBar } from "./DiskChangeNotice"
import { WORKSPACE_TEXT as TEXT } from "../../lib/storage/workspaceText"
import { REACH_ASKING } from "../../lib/storage/unsavedEdits"
import { useAppStore } from "../../store/appStore"

export function UnreachableNotice({ storage }) {
  const status = useAppStore((s) => s.workspaceStatus)
  const isAsking = useAppStore((s) => s.reachState === REACH_ASKING)
  if (!storage) return null
  if (isAsking) {
    return (
      <NoticeBar message={TEXT.returnedChanged}>
        <Button size="sm" onClick={storage.loadFiles}>{TEXT.loadFiles}</Button>
        <Button size="sm" variant="outline" onClick={storage.keepEdits}>{TEXT.keepMine}</Button>
      </NoticeBar>
    )
  }
  if (!status.unreachable) return null
  return (
    <NoticeBar message={TEXT.unreachable(status.name, status.path)}>
      <Button size="sm" variant="outline" onClick={storage.locate}>{TEXT.locate}</Button>
      <Button size="sm" variant="outline" onClick={storage.close}>{TEXT.close}</Button>
    </NoticeBar>
  )
}
