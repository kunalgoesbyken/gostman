import { memo } from "react"
import { Activity, Copy, GitFork, LayoutTemplate, Pencil, Plus, Trash2, Workflow } from "lucide-react"
import { Button, IconButton } from "../ui/button"
import { FeatureEmpty } from "../features/FeatureEmpty"
import { EntityList } from "../sidebar/EntityList"
import { Toolbar } from "../ui/panel"
import { DEPENDENCIES_TEXT } from "../../lib/dependencies/dependenciesText"
import { FLOW_TEXT } from "../../lib/flows/flowsText"
import { MONITORS_TEXT } from "../../lib/monitors/monitorsText"
import { allStepIds } from "../../lib/flows/model"
import { selectActiveTab, useAppStore } from "../../store/appStore"

const menuItems = (flowId, actions, monitors) => [
  { id: "rename", label: FLOW_TEXT.rename, icon: Pencil, onSelect: () => actions.rename(flowId) },
  { id: "duplicate", label: FLOW_TEXT.duplicate, icon: Copy, onSelect: () => actions.duplicate(flowId) },
  { id: "monitor", label: MONITORS_TEXT.menuFlow, icon: Activity, onSelect: () => monitors.open({ kind: "flow", id: flowId }) },
  { id: "delete", label: FLOW_TEXT.remove, icon: Trash2, destructive: true, onSelect: () => actions.remove(flowId) },
]

export const FlowList = memo(function FlowList({ actions, monitors }) {
  const flows = useAppStore((s) => s.flows)
  const openDependencyGraph = useAppStore((s) => s.openDependencyGraph)
  const activeFlowId = useAppStore((s) => selectActiveTab(s).flowId)

  if (flows.length === 0) {
    return (
      <FeatureEmpty
        surface="flows"
        hideTry
        icon={Workflow}
        title={FLOW_TEXT.emptyTitle}
        description={FLOW_TEXT.emptyDescription}
        before={(
          <>
            <Button size="sm" onClick={() => actions.create(false)}>
              <Plus />
              {FLOW_TEXT.newFlow}
            </Button>
            <Button size="sm" variant="outline" onClick={() => actions.create(true)}>
              <LayoutTemplate />
              {FLOW_TEXT.example}
            </Button>
          </>
        )}
      />
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Toolbar className="justify-between pe-1.5">
        <span className="text-xs text-muted-foreground">{FLOW_TEXT.count(flows.length)}</span>
        <div className="flex items-center">
          <IconButton label={DEPENDENCIES_TEXT.title} icon={GitFork} onClick={() => openDependencyGraph()} />
          <IconButton label={FLOW_TEXT.example} icon={LayoutTemplate} onClick={() => actions.create(true)} />
          <IconButton label={FLOW_TEXT.newFlow} icon={Plus} onClick={() => actions.create(false)} />
        </div>
      </Toolbar>
      <EntityList
        label={FLOW_TEXT.listLabel}
        items={flows.map((flow) => ({ id: flow.id, name: flow.name, meta: FLOW_TEXT.steps(allStepIds(flow.steps).length), actionsLabel: FLOW_TEXT.actions(flow.name) }))}
        activeId={activeFlowId}
        icon={Workflow}
        menuItems={(flowId) => menuItems(flowId, actions, monitors)}
        onOpen={actions.open}
        onRemove={actions.remove}
      />
    </div>
  )
})
