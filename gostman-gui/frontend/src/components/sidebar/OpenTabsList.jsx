import { memo, useCallback, useMemo, useState } from "react"
import { X } from "lucide-react"
import { IconButton } from "../ui/button"
import { ContextMenu } from "../ui/ContextMenu"
import { ORIENTATION, moveFocus } from "../../lib/tree/rovingFocus"
import { TabMark } from "../tabs/TabMark"
import { isTabDirty, savedForTab, tabHint, tabLabel, tabTitle } from "../../lib/tabs/tabDisplay"
import { TAB_BAR_TEXT as TEXT } from "../../lib/tabs/tabBarText"
import { tabMenuItems } from "../../lib/tabs/tabMenu"
import { cn } from "../../lib/utils"
import { useAppStore } from "../../store/appStore"
import { rowClass } from "../ui/interactive"

const ROW_KEYS = { selector: "[data-open-tab]", orientation: ORIENTATION.vertical }

const OpenTabRow = memo(function OpenTabRow({ tab, saved, isActive, onSelect, onClose, onOpenMenu }) {
  const title = tabTitle(tab)
  const isDirty = isTabDirty(tab, saved)

  return (
    <li
      title={tabHint(tab)}
      onContextMenu={(event) => {
        event.preventDefault()
        onOpenMenu(tab.id, { x: event.clientX, y: event.clientY })
      }}
      className={cn("group flex items-center pe-1 text-xs", rowClass(isActive))}
    >
      <button
        type="button"
        data-open-tab={tab.id}
        aria-current={isActive ? "true" : undefined}
        tabIndex={isActive ? 0 : -1}
        onClick={() => onSelect(tab.id)}
        className="flex h-7 min-w-0 flex-1 items-center gap-1.5 ps-3 text-start"
      >
        <span className="flex w-10 shrink-0 items-center">
          <TabMark compact tab={tab} />
        </span>
        <span className={cn("truncate", tab.isPreview && "italic")}>{tabLabel(tab)}</span>
        {isDirty && <span role="img" aria-label={TEXT.unsaved} className="h-1.5 w-1.5 shrink-0 rounded-full bg-muted-foreground" />}
      </button>
      <IconButton label={TEXT.close(title)} icon={X} size="icon-xs" tabIndex={-1} onClick={() => onClose(tab.id)} />
    </li>
  )
})

export const OpenTabsList = memo(function OpenTabsList({ requests, actions, onSelect, onClose }) {
  const tabs = useAppStore((s) => s.tabs)
  const activeTabId = useAppStore((s) => s.activeTabId)
  const flows = useAppStore((s) => s.flows)
  const besideTabId = useAppStore((s) => s.besideTabId)
  const requestsById = useMemo(() => new Map(requests.map((request) => [request.id, request])), [requests])
  const flowsById = useMemo(() => new Map(flows.map((flow) => [flow.id, flow])), [flows])
  const specs = useAppStore((s) => s.specs)
  const saved = useMemo(() => ({ requests: requestsById, flows: flowsById, specs: new Map(specs.map((spec) => [spec.id, spec])) }), [requestsById, flowsById, specs])
  const [menu, setMenu] = useState(null)
  const menuTab = menu && tabs.find((candidate) => candidate.id === menu.tabId)
  const openMenu = useCallback((tabId, position) => setMenu({ tabId, position }), [])

  return (
    <>
      <ul aria-label={TEXT.openRequests} onKeyDown={(event) => moveFocus(event, ROW_KEYS)} className="min-h-0 flex-1 overflow-y-auto">
        {tabs.map((tab) => (
          <OpenTabRow
            key={tab.id}
            tab={tab}
            saved={savedForTab(tab, saved)}
            isActive={tab.id === activeTabId}
            onSelect={onSelect}
            onClose={onClose}
            onOpenMenu={openMenu}
          />
        ))}
      </ul>
      {menuTab && <ContextMenu position={menu.position} title="" items={tabMenuItems(menuTab, tabs, actions, onClose, besideTabId)} onClose={() => setMenu(null)} />}
    </>
  )
})
