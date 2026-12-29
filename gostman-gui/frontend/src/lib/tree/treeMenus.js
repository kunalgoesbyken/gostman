import { Activity, ArrowDown, ArrowDownAZ, ArrowDownZA, ArrowUp, Bug, CheckSquare, ClipboardPaste, Copy, Download, Eye, FileCheck, FileSearch, Folder, FolderInput, FolderPlus, Link2, ListChecks, MoreHorizontal, Palette, Pencil, Plus, RefreshCw, Scissors, Settings2, Share2, Tag, Trash2, Workflow, X } from "lucide-react"
import { CONTRACT_TEXT } from "../request/checksText"
import { DEPENDENCIES_TEXT } from "../dependencies/dependenciesText"
import { DIALOG_TEXT } from "../shell/dialogText"
import { ROOT_ID, ROW_FOLDER, ROW_REQUEST, listFolders } from "./collectionTree"
import { FOLDER_SETTINGS_TEXT } from "../request/folderSettingsText"
import { SPEC_TEXT } from "../specs/specText"
import { TREE_CHORDS, bindingLabel } from "../shell/shortcuts"
import { SORT_ASCENDING, SORT_DESCENDING, STEP_DOWN, STEP_UP, canDropFolder } from "./treeMoves"
import { outermostEntries } from "./treeSelection"
import { LINK_TEXT, TREE_TEXT } from "./treeText"
import { isLink } from "../request/links"
import { MONITORS_TEXT } from "../monitors/monitorsText"

export const MENU_ACTIONS = "actions"
export const MENU_MOVE = "move"

export const MENU_OWNER_SELECTION = "selection"
export const MENU_OWNER_ROOT = "root"

function specSyncItems(folder, actions, watchesSpec) {
  return [
    { id: "spec-sync", label: SPEC_TEXT.checkForUpdates, icon: RefreshCw, onSelect: () => actions.openapi.check(folder.id) },
    { id: "spec-watch", label: watchesSpec ? SPEC_TEXT.watchStop : SPEC_TEXT.watchStart, icon: Eye, onSelect: () => actions.openapi.toggleWatch(folder.id) },
  ]
}

function specMenuItems(folder, actions, { checksContract, syncsSpec, watchesSpec }) {
  return [
    ...(syncsSpec ? specSyncItems(folder, actions, watchesSpec) : []),
    { id: "spec-browse", label: SPEC_TEXT.browseSpec, icon: FileSearch, onSelect: () => actions.openapi.browseFolder(folder.id) },
    { id: "spec-contract", label: checksContract ? CONTRACT_TEXT.stop : CONTRACT_TEXT.start, icon: FileCheck, onSelect: () => actions.openapi.toggleContract(folder.id) },
  ]
}

function arrangeItems(source, context) {
  const { actions, showMoveTargets, hasClipboard, pasteRow, selectRow } = context
  return [
    { id: "select", label: TREE_TEXT.select, icon: CheckSquare, onSelect: () => selectRow(source) },
    { id: "move-up", label: TREE_TEXT.moveUp, icon: ArrowUp, shortcut: bindingLabel(TREE_CHORDS.moveUp), disabled: !actions.tree.canStep(source, STEP_UP), onSelect: () => actions.tree.stepItem(source, STEP_UP) },
    { id: "move-down", label: TREE_TEXT.moveDown, icon: ArrowDown, shortcut: bindingLabel(TREE_CHORDS.moveDown), disabled: !actions.tree.canStep(source, STEP_DOWN), onSelect: () => actions.tree.stepItem(source, STEP_DOWN) },
    { id: "move", label: TREE_TEXT.moveToFolder, icon: FolderInput, keepOpen: true, onSelect: showMoveTargets },
    { id: "cut", label: TREE_TEXT.cut, icon: Scissors, shortcut: bindingLabel(TREE_CHORDS.cut), onSelect: () => actions.tree.cutItem(source) },
    { id: "copy", label: TREE_TEXT.copy, icon: Copy, shortcut: bindingLabel(TREE_CHORDS.copy), onSelect: () => actions.tree.copyItem(source) },
    ...(source.kind === ROW_REQUEST ? [{ id: "copy-link", label: LINK_TEXT.copyAsLink, icon: Link2, onSelect: () => actions.tree.copyLink(source) }] : []),
    { id: "paste", label: TREE_TEXT.paste, icon: ClipboardPaste, shortcut: bindingLabel(TREE_CHORDS.paste), disabled: !hasClipboard, onSelect: () => actions.tree.pasteItem(pasteRow) },
  ]
}

const renameItem = (onSelect) => ({ id: "rename", label: DIALOG_TEXT.rename, icon: Pencil, onSelect })

const duplicateItem = (source, actions) => ({ id: "duplicate", label: TREE_TEXT.duplicate, icon: Copy, shortcut: bindingLabel(TREE_CHORDS.duplicate), onSelect: () => actions.tree.duplicateItem(source) })

const deleteItem = (onSelect) => ({ id: "delete", label: TREE_TEXT.delete, icon: Trash2, destructive: true, onSelect })

function sortItems(containerId, actions) {
  return [
    { id: "sort-ascending", label: TREE_TEXT.sortAscending, icon: ArrowDownAZ, disabled: !actions.tree.canSort(containerId, SORT_ASCENDING), onSelect: () => actions.tree.sortChildren(containerId, SORT_ASCENDING) },
    { id: "sort-descending", label: TREE_TEXT.sortDescending, icon: ArrowDownZA, disabled: !actions.tree.canSort(containerId, SORT_DESCENDING), onSelect: () => actions.tree.sortChildren(containerId, SORT_DESCENDING) },
  ]
}

function folderMenuItems(folder, context) {
  const { actions, isLinked, isCollection, canExport, editLabels } = context
  const source = { kind: ROW_FOLDER, id: folder.id }
  return [
    { id: "new-request", label: TREE_TEXT.newRequest, icon: Plus, onSelect: () => actions.newRequest(folder.id) },
    renameItem(() => actions.renameFolder(folder)),
    duplicateItem(source, actions),
    { id: "run", label: TREE_TEXT.runFolder, icon: ListChecks, onSelect: () => actions.openRunner(folder.id) },
    { id: "share", label: TREE_TEXT.shareFolder, icon: Share2, onSelect: () => actions.shareFolder(folder.id) },
    ...(canExport ? [{ id: "export", label: TREE_TEXT.exportCollection, icon: Download, onSelect: () => actions.exportFolder(folder.id) }] : []),
    { id: "settings", label: isCollection ? FOLDER_SETTINGS_TEXT.collectionMenu : FOLDER_SETTINGS_TEXT.menuSettings, icon: Settings2, onSelect: () => actions.openFolderSettings(folder.id) },
    {
      id: "more",
      label: TREE_TEXT.more,
      icon: MoreHorizontal,
      items: [
        { id: "new-subfolder", label: TREE_TEXT.newSubfolder, icon: FolderPlus, onSelect: () => actions.createFolder(folder.id) },
        { id: "monitor", label: MONITORS_TEXT.menuFolder, icon: Activity, onSelect: () => actions.monitors.open({ kind: "folder", id: folder.id }) },
        { id: "dependencies", label: DEPENDENCIES_TEXT.menuFolder, icon: Workflow, onSelect: () => actions.openDependencyGraph(folder.id) },
        { id: "negative", label: TREE_TEXT.negativeFolder, icon: Bug, onSelect: () => actions.negative.open(folder.id) },
        ...(isLinked ? specMenuItems(folder, actions, context) : [{ id: "spec-link", label: CONTRACT_TEXT.link, icon: FileCheck, onSelect: () => actions.openapi.linkFolder(folder) }]),
        { id: "labels", label: TREE_TEXT.editLabels, icon: Palette, onSelect: () => editLabels(source) },
        ...sortItems(folder.id, actions),
        ...arrangeItems(source, { ...context, pasteRow: source }),
      ],
    },
    deleteItem(() => actions.deleteFolder(folder)),
  ]
}

function linkMenuItems(request, context) {
  const { actions } = context
  const source = { kind: ROW_REQUEST, id: request.id }
  return [
    { id: "open-source", label: LINK_TEXT.openSource, icon: Link2, onSelect: () => actions.openRequest(request) },
    renameItem(() => actions.renameRequest(request)),
    ...arrangeItems(source, { ...context, pasteRow: source }),
    duplicateItem(source, actions),
    deleteItem(() => actions.deleteRequest(request)),
  ]
}

function requestMenuItems(request, context) {
  if (isLink(request)) return linkMenuItems(request, context)
  const { actions, editLabels } = context
  const source = { kind: ROW_REQUEST, id: request.id }
  return [
    renameItem(() => actions.renameRequest(request)),
    { id: "tags", label: TREE_TEXT.editTags, icon: Tag, onSelect: () => editLabels(source) },
    { id: "share", label: TREE_TEXT.shareRequest, icon: Share2, onSelect: () => actions.shareRequest(request.id) },
    ...arrangeItems(source, { ...context, pasteRow: source }),
    duplicateItem(source, actions),
    deleteItem(() => actions.deleteRequest(request)),
  ]
}

function moveTargetItems(source, subject, context) {
  const { tree, actions, state } = context
  const currentParent = (source.kind === ROW_FOLDER ? subject.parentId : subject.folderId) || ROOT_ID
  const isAllowed = (folderId) => source.kind !== ROW_FOLDER || canDropFolder(state.folders, source.id, folderId)
  const topLevel = {
    id: "top-level",
    label: TREE_TEXT.topLevel,
    disabled: currentParent === ROOT_ID,
    onSelect: () => actions.tree.moveToFolder(source, ROOT_ID),
  }
  const targets = listFolders(tree).map(({ folder, depth }) => ({
    id: folder.id,
    label: folder.name,
    icon: Folder,
    indent: depth,
    disabled: folder.id === currentParent || !isAllowed(folder.id) || folder.id === source.id,
    onSelect: () => actions.tree.moveToFolder(source, folder.id),
  }))
  return [topLevel, ...targets]
}

function selectionActionItems(context) {
  const { entries, actions, showMoveTargets, clearSelection } = context
  return [
    { id: "move-selection", label: TREE_TEXT.moveSelection, icon: FolderInput, keepOpen: true, onSelect: showMoveTargets },
    { id: "delete-selection", label: TREE_TEXT.deleteSelection, icon: Trash2, destructive: true, onSelect: () => actions.deleteItems(entries, clearSelection) },
    { id: "clear-selection", label: TREE_TEXT.clearSelection, icon: X, onSelect: clearSelection },
  ]
}

function selectionMoveItems(context) {
  const { entries, actions, state, tree, clearSelection } = context
  const outermost = outermostEntries(entries, state.folders, state.requests)
  const movesInto = (folderId) => outermost.some((entry) => entry.kind !== ROW_FOLDER || (entry.id !== folderId && canDropFolder(state.folders, entry.id, folderId)))
  const moveTo = (folderId) => () => {
    actions.tree.moveItemsToFolder(outermost, folderId)
    clearSelection()
  }
  const topLevel = { id: "top-level", label: TREE_TEXT.topLevel, onSelect: moveTo(ROOT_ID) }
  const targets = listFolders(tree).map(({ folder, depth }) => ({
    id: folder.id,
    label: folder.name,
    icon: Folder,
    indent: depth,
    disabled: !movesInto(folder.id),
    onSelect: moveTo(folder.id),
  }))
  return [topLevel, ...targets]
}

export const rootMenuItems = (actions) => sortItems(ROOT_ID, actions)

export function menuItemsFor(menu, context) {
  if (menu.owner === MENU_OWNER_ROOT) return rootMenuItems(context.actions)
  if (menu.owner === MENU_OWNER_SELECTION) return menu.view === MENU_MOVE ? selectionMoveItems(context) : selectionActionItems(context)
  const { row } = menu
  if (menu.view === MENU_MOVE) {
    const isFolder = row.kind === ROW_FOLDER
    const source = { kind: row.kind, id: isFolder ? row.folder.id : row.request.id }
    return moveTargetItems(source, isFolder ? row.folder : row.request, context)
  }
  if (row.kind === ROW_FOLDER) return folderMenuItems(row.folder, context)
  return requestMenuItems(row.request, context)
}
