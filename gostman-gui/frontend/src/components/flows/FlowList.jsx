import { memo, useState } from "react"
import { Activity, Copy, GitFork, LayoutTemplate, MoreHorizontal, Pencil, Plus, Trash2, Workflow } from "lucide-react"
import { Button, IconButton } from "../ui/button"
import { ContextMenu } from "../ui/ContextMenu"
import { FeatureEmpty } from "../features/FeatureEmpty"
import { Toolbar } from "../ui/panel"
import { DEPENDENCIES_TEXT } from "../../lib/dependencies/dependenciesText"
import { FLOW_TEXT } from "../../lib/flows/flowsText"
import { MONITORS_TEXT } from "../../lib/monitors/monitorsText"
import { allStepIds } from "../../lib/flows/model"
import { ORIENTATION, moveFocus } from "../../lib/tree/rovingFocus"
import { isRemoveKey } from "../../lib/shell/shortcuts"
import { cn } from "../../lib/utils"
import { selectActiveTab, useAppStore } from "../../store/appStore"

const ROW_KEYS = { selector: "[data-flow-row]", orientation: ORIENTATION.vertical }

function FlowRow({ flow, isActive, actions, onMenu }) {
  const openMenu = (event) => {
    event.preventDefault()
    const rect = event.currentTarget.getBoundingClientRect()
    onMenu(flow.id, { x: event.clientX || rect.left, y: event.clientY || rect.bottom })
  }
  const handleKeyDown = (event) => {
    if (!isRemoveKey(event)) return
    event.preventDefault()
    actions.remove(flow.id)
  }
  return (
    <li className="group relative flex items-center" onContextMenu={openMenu}>
      <button
        type="button"
        data-flow-row={flow.id}
        aria-current={isActive || undefined}
        onClick={() => actions.open(flow.id)}
        onKeyDown={handleKeyDown}
        className={cn(
          "flex h-7 min-w-0 flex-1 items-center gap-2 ps-3 pe-9 text-start text-xs hover:bg-accent",
          isActive ? "bg-accent text-foreground" : "text-muted-foreground"
        )}
      >
        <Workflow aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-foreground">{flow.name}</span>
        <span className="shrink-0 text-2xs group-focus-within:hidden group-hover:hidden">{FLOW_TEXT.steps(allStepIds(flow.steps).length)}</span>
      </button>
      <IconButton
        label={FLOW_TEXT.actions(flow.name)}
        icon={MoreHorizontal}
        size="icon-xs"
        onClick={openMenu}
        className="absolute end-1.5 opacity-0 focus-visible:opacity-100 group-hover:opacity-100 max-md:opacity-100"
      />
    </li>
  )
}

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
  const [menu, setMenu] = useState(null)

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
      <ul aria-label={FLOW_TEXT.listLabel} onKeyDown={(event) => moveFocus(event, ROW_KEYS)} className="min-h-0 flex-1 overflow-y-auto py-1">
        {flows.map((flow) => (
          <FlowRow key={flow.id} flow={flow} isActive={flow.id === activeFlowId} actions={actions} onMenu={(flowId, position) => setMenu({ flowId, position })} />
        ))}
      </ul>
      {menu && <ContextMenu position={menu.position} title="" items={menuItems(menu.flowId, actions, monitors)} onClose={() => setMenu(null)} />}
    </div>
  )
})
