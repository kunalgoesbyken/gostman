import { Suspense, memo, useEffect, useRef, useState } from "react"
import { Check, FileCode, FolderPlus, Plus, RotateCcw, Undo2, Upload } from "lucide-react"
import { IconButton } from "../ui/button"
import { ContextMenu } from "../ui/ContextMenu"
import { ResizablePane, Toolbar } from "../ui/panel"
import { OverflowTabsList, TabCount, Tabs, TabsContent } from "../ui/tabs"
import { CollectionTree } from "./CollectionTree"
import { GlobalSearch } from "./GlobalSearch"
import { OpenTabsList } from "./OpenTabsList"
import { IMPORT_TEXT } from "../../lib/data/importText"
import { SIDEBAR_PANE, isNarrowViewport } from "../../lib/shell/layout"
import { SPEC_LIST_TEXT } from "../../lib/specs/specEditorText"
import { SIDEBAR_TEXT, sidebarViewName } from "../../lib/tree/sidebarText"
import { TRASH_TEXT } from "../../lib/tree/trashText"
import { DEFAULT_SIDEBAR_VIEWS, VIEW_COLLECTIONS, VIEW_FLOWS, VIEW_HISTORY, VIEW_SEARCH, VIEW_SPECS, VIEW_TABS, basicViews, canHideView, visibleViews, withViewRevealed, withViewVisible } from "../../lib/tree/sidebarViews"
import { updatePreferences, useIsBasicInterface, usePreferences } from "../../lib/appearance/preferences"
import { cn } from "../../lib/utils"
import { useShortcutLabel } from "../../hooks/useShortcuts"
import { EDGE_END } from "../../hooks/usePaneResize"
import { useRevealed } from "../../hooks/useRevealed"
import { useStableCallback } from "../../hooks/useStableCallback"
import { hintWithShortcut } from "../../lib/shell/shortcuts"
import { whenIdle } from "../../lib/idle"
import { useAppStore } from "../../store/appStore"
import { lazyNamed } from "../../lib/shell/lazyNamed"

const loadSidebarLists = () => import("./sidebarLists")
const FlowList = lazyNamed(loadSidebarLists, "FlowList")
const SpecList = lazyNamed(loadSidebarLists, "SpecList")
const HistoryList = lazyNamed(loadSidebarLists, "HistoryList")

const LIST_OWNS_ADD = [VIEW_FLOWS, VIEW_SPECS]
const VIEW_CLASS = "flex min-h-0 flex-1 flex-col"

const Unchecked = ({ className }) => <span aria-hidden="true" className={className} />

function viewMenuItems(views) {
  const toggles = views.map((entry) => ({
    label: sidebarViewName(entry.id),
    icon: entry.visible ? Check : Unchecked,
    disabled: entry.visible && !canHideView(views, entry.id),
    keepOpen: true,
    onSelect: () => updatePreferences({ sidebarViews: withViewVisible(views, entry.id, !entry.visible) }),
  }))
  return [...toggles, { label: SIDEBAR_TEXT.resetViews, icon: RotateCcw, onSelect: () => updatePreferences({ sidebarViews: DEFAULT_SIDEBAR_VIEWS }) }]
}

const viewCount = (id, tabCount, historyCount) => {
  if (id === VIEW_TABS) return tabCount
  return id === VIEW_HISTORY ? historyCount : 0
}

function viewItems(shown, tabCount, historyCount) {
  return shown.map((id) => {
    const count = viewCount(id, tabCount, historyCount)
    const name = sidebarViewName(id)
    return { value: id, label: name, detail: count > 0 ? count : undefined, content: <>{name}{count > 0 && <TabCount>{count}</TabCount>}</> }
  })
}

export const Sidebar = memo(function Sidebar({ folders, requests, requestHistory, activeRequestId, actions, onTabSelect, onTabClose }) {
  const tabCount = useAppStore((s) => s.tabs.length)
  const { sidebarViews: views, tabPlacement } = usePreferences()
  const isBasic = useIsBasicInterface()
  const listsTabs = tabPlacement === "sidebar"
  const [chosen, setView] = useState(VIEW_COLLECTIONS)
  const revealed = useRevealed(chosen)
  const listed = isBasic ? basicViews(revealed) : visibleViews(views)
  const shown = listsTabs ? [VIEW_TABS, ...listed.filter((id) => id !== VIEW_TABS)] : listed
  const viewRequest = useAppStore((s) => s.sidebarViewRequest)
  const [handledRequest, setHandledRequest] = useState(null)
  if (viewRequest !== handledRequest) {
    setHandledRequest(viewRequest)
    if (viewRequest) setView(viewRequest.view)
  }
  useEffect(() => whenIdle(loadSidebarLists), [])
  const view = shown.includes(chosen) ? chosen : shown[0]
  const [menuPosition, setMenuPosition] = useState(null)
  const [addPosition, setAddPosition] = useState(null)
  const addRef = useRef(null)
  const toggleAddMenu = () => {
    const rect = addRef.current.getBoundingClientRect()
    setAddPosition(addPosition ? null : { x: rect.right, y: rect.bottom })
  }
  const newRequestShortcut = useShortcutLabel("newRequest")
  const closeSidebar = useAppStore((s) => s.closeSidebar)
  const searchNonce = useAppStore((s) => s.globalSearch.nonce)
  const [handledNonce, setHandledNonce] = useState(0)
  if (searchNonce !== handledNonce) {
    setHandledNonce(searchNonce)
    if (searchNonce !== 0) setView(VIEW_SEARCH)
  }
  const revealView = useStableCallback((id) => {
    const revealedViews = withViewRevealed(views, id)
    if (!isBasic && revealedViews !== views) updatePreferences({ sidebarViews: revealedViews })
  })
  useEffect(() => {
    if (searchNonce !== 0) revealView(VIEW_SEARCH)
  }, [searchNonce, revealView])
  useEffect(() => {
    if (viewRequest) revealView(viewRequest.view)
  }, [viewRequest, revealView])
  const selectTab = (tabId) => {
    onTabSelect(tabId)
    if (isNarrowViewport()) closeSidebar()
  }
  const openImportDialog = useAppStore((s) => s.openImportDialog)
  const addItems = [
    { id: "new-request", label: SIDEBAR_TEXT.newRequest, icon: Plus, shortcut: newRequestShortcut, onSelect: () => actions.newRequest() },
    { id: "new-folder", label: SIDEBAR_TEXT.newFolder, icon: FolderPlus, onSelect: () => actions.createFolder() },
    ...(isBasic ? [] : [{ id: "new-spec", label: SPEC_LIST_TEXT.newSpec, icon: FileCode, onSelect: () => actions.specs.create() }]),
    { id: "import", label: IMPORT_TEXT.importButton, icon: Upload, onSelect: openImportDialog },
    { id: "trash", label: TRASH_TEXT.title, icon: Undo2, onSelect: actions.trash.open },
  ]

  return (
    <ResizablePane
      as="aside"
      pane={SIDEBAR_PANE}
      edge={EDGE_END}
      label={SIDEBAR_TEXT.resize}
      onClose={closeSidebar}
      handleClassName="max-md:hidden"
      data-pane="sidebar"
      aria-label={SIDEBAR_TEXT.label}
      className="flex w-72 max-w-full shrink-0 flex-col border-e border-border max-md:absolute max-md:inset-y-0 max-md:start-0 max-md:z-30 max-md:bg-background max-md:shadow-lg md:relative md:w-[var(--sidebar-width)]"
    >
      <Tabs value={view} onValueChange={setView} className="flex min-h-0 flex-1 flex-col">
        <Toolbar className="pe-1">
          <div
            className="flex min-w-0 flex-1 self-stretch"
            onContextMenu={(event) => {
              event.preventDefault()
              if (!isBasic) setMenuPosition({ x: event.clientX, y: event.clientY })
            }}
          >
            <OverflowTabsList label={SIDEBAR_TEXT.views} items={viewItems(shown, tabCount, requestHistory.length)} moreLabel={SIDEBAR_TEXT.more} moreHint={SIDEBAR_TEXT.moreHint} compactMore />
          </div>
          <div className={cn("flex shrink-0 items-center gap-0", LIST_OWNS_ADD.includes(view) && "hidden")}>
            <IconButton ref={addRef} label={hintWithShortcut(SIDEBAR_TEXT.add, newRequestShortcut)} icon={Plus} aria-haspopup="menu" aria-expanded={Boolean(addPosition)} onClick={toggleAddMenu} />
          </div>
        </Toolbar>

        <TabsContent value={VIEW_TABS} className={VIEW_CLASS}>
          <OpenTabsList requests={requests} actions={actions} onSelect={selectTab} onClose={onTabClose} />
        </TabsContent>
        <TabsContent value={VIEW_COLLECTIONS} className={VIEW_CLASS}>
          <CollectionTree folders={folders} requests={requests} activeRequestId={activeRequestId} actions={actions} />
        </TabsContent>
        <TabsContent value={VIEW_FLOWS} className={VIEW_CLASS}>
          <Suspense fallback={null}>
            <FlowList actions={actions.flows} monitors={actions.monitors} />
          </Suspense>
        </TabsContent>
        <TabsContent value={VIEW_SPECS} className={VIEW_CLASS}>
          <Suspense fallback={null}>
            <SpecList actions={actions.specs} />
          </Suspense>
        </TabsContent>
        <TabsContent value={VIEW_SEARCH} className={VIEW_CLASS}>
          <GlobalSearch requests={requests} history={requestHistory} actions={actions} />
        </TabsContent>
        <TabsContent value={VIEW_HISTORY} className={VIEW_CLASS}>
          <Suspense fallback={null}>
            <HistoryList entries={requestHistory} folders={folders} actions={actions} />
          </Suspense>
        </TabsContent>
      </Tabs>
      {addPosition && <ContextMenu position={addPosition} title={SIDEBAR_TEXT.add} items={addItems} onClose={() => setAddPosition(null)} />}
      {menuPosition && <ContextMenu position={menuPosition} title={SIDEBAR_TEXT.viewsMenu} items={viewMenuItems(views)} onClose={() => setMenuPosition(null)} />}
    </ResizablePane>
  )
})
