import { FileWarning } from "lucide-react"
import { Button } from "../ui/button"
import { isFlowDirty } from "../../lib/flows/edit"
import { isRequestDirty } from "../../lib/request/requestChanges"
import { isSpecDirty } from "../../lib/specs/specDocument"
import { WORKSPACE_TEXT as TEXT } from "../../lib/storage/workspaceText"
import { useActiveTab, useAppStore } from "../../store/appStore"
import { isFlowTab, isSpecTab } from "../../store/selectors"

export function NoticeBar({ message, children }) {
  return (
    <div role="status" className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-3 py-1.5 text-xs text-warning">
      <FileWarning aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      <span className="min-w-0 flex-1">{message}</span>
      {children}
    </div>
  )
}

const KINDS = [
  { isTab: isFlowTab, message: 'diskChangedFlow', saved: (state, tab) => state.flows.find((flow) => flow.id === tab.flowId), isDirty: (tab, saved) => isFlowDirty(tab.flowDraft, saved) },
  { isTab: isSpecTab, message: 'diskChangedSpec', saved: (state, tab) => state.specs.find((spec) => spec.id === tab.specId), isDirty: (tab, saved) => isSpecDirty(tab.specDraft, saved) },
  { isTab: () => true, message: 'diskChanged', saved: (state, tab) => state.requests.find((request) => request.id === tab.request.id), isDirty: (tab, saved) => isRequestDirty(tab.request, saved) },
]

export function DiskChangeNotice() {
  const tab = useActiveTab()
  const kind = KINDS.find((candidate) => candidate.isTab(tab))
  const saved = useAppStore((s) => (tab.diskChange ? kind.saved(s, tab) : null))
  const isGone = useAppStore((s) => Boolean(tab.vanished) && !s.requests.some((request) => request.id === tab.request.id))
  const resolve = useAppStore((s) => s.resolveDiskChange)

  if (isGone) return <NoticeBar message={TEXT.vanished} />
  if (!tab.diskChange || saved !== tab.diskChange || !kind.isDirty(tab, saved)) return null

  return (
    <NoticeBar message={TEXT[kind.message]}>
      <Button size="sm" variant="outline" onClick={() => resolve(tab.id, false)}>{TEXT.keepMine}</Button>
      <Button size="sm" variant="outline" onClick={() => resolve(tab.id, true)}>{TEXT.loadTheirs}</Button>
    </NoticeBar>
  )
}
