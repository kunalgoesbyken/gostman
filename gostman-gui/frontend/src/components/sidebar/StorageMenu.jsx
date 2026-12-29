import { Suspense, useCallback, useEffect, useRef, useState } from "react"
import { AlertTriangle, ChevronDown, Download, Folder, HardDrive, MonitorDown, ShieldAlert } from "lucide-react"
import { Button, ICON_ONLY_BELOW_MD } from "../ui/button"
import { ContextMenu } from "../ui/ContextMenu"
import { DialogPending } from "../ui/dialog"
import { WorkspaceMenu } from "./WorkspaceMenu"
import { useShortcutLabel } from "../../hooks/useShortcuts"
import { hintWithShortcut } from "../../lib/shell/shortcuts"
import { APP_TEXT } from "../../lib/appText"
import { openLink } from "../../lib/about"
import { EXPORT_TAB } from "../../lib/data/transferTabs"
import { RELEASES_URL } from "../../lib/siteLinks"
import { WORKSPACE_TEXT as TEXT } from "../../lib/storage/workspaceText"
import { useAppStore } from "../../store/appStore"
import { useGitStore } from "../../lib/git/gitSession"
import { cn } from "../../lib/utils"
import { lazyDialog } from "../../lib/shell/lazyNamed"

const GitPanel = lazyDialog(() => import("../git/GitPanel"), "GitPanel")

const BUTTON_CLASS = "min-w-0 max-w-[14rem] shrink"


function useCommentsSync(comments, path) {
  const gitState = useGitStore((s) => s.state)

  useEffect(() => {
    comments.load(path)
  }, [comments, path, gitState])
}

function useGitState(git, path) {
  const requests = useAppStore((s) => s.requests)
  const folders = useAppStore((s) => s.folders)

  useEffect(() => {
    const refresh = () => git.refreshState().catch(() => {})
    window.addEventListener("focus", refresh)
    return () => window.removeEventListener("focus", refresh)
  }, [git])

  useEffect(() => {
    git.refreshState().catch(() => {})
  }, [git, path, requests, folders])
}

function BrowserStorage() {
  const openImportDialog = useAppStore((s) => s.openImportDialog)
  const [anchor, setAnchor] = useState(null)
  const buttonRef = useRef(null)
  const toggle = () => {
    const rect = buttonRef.current.getBoundingClientRect()
    setAnchor(anchor ? null : { x: rect.left, y: rect.bottom })
  }
  const items = [
    { id: "backup", label: TEXT.browserBackup, icon: Download, onSelect: () => openImportDialog(EXPORT_TAB) },
    { id: "desktop", label: TEXT.browserDesktop, icon: MonitorDown, onSelect: () => openLink(RELEASES_URL) },
    { id: "browser-note", note: true, label: TEXT.browserHint },
  ]
  return (
    <>
      <Button ref={buttonRef} variant="ghost" aria-haspopup="menu" aria-expanded={Boolean(anchor)} title={TEXT.browserHint} onClick={toggle} className={cn(BUTTON_CLASS, ICON_ONLY_BELOW_MD)}>
        <HardDrive />
        <span className="truncate max-md:sr-only">{TEXT.browserLabel}</span>
        <ChevronDown />
      </Button>
      {anchor && <ContextMenu position={anchor} title={TEXT.browserLabel} items={items} onClose={() => setAnchor(null)} />}
    </>
  )
}

function FolderStorage({ storage }) {
  const status = useAppStore((s) => s.workspaceStatus)
  const isOpen = useAppStore((s) => s.workspaceMenuOpen)
  const setOpen = useAppStore((s) => s.setWorkspaceMenuOpen)
  const isRestricted = useAppStore((s) => s.isRestricted)
  const isGitOpen = useGitStore((s) => s.isOpen)
  const buttonRef = useRef(null)
  const shortcut = useShortcutLabel("workspaceSwitcher")
  const { refresh } = storage
  useGitState(storage.git, status.path)
  useCommentsSync(storage.comments, status.path)

  useEffect(() => {
    refresh()
    window.addEventListener("focus", refresh)
    return () => window.removeEventListener("focus", refresh)
  }, [refresh])

  const closeMenu = useCallback(() => setOpen(false), [setOpen])

  const hasFolder = status.path !== ""
  const Icon = hasFolder ? Folder : HardDrive
  const title = isRestricted ? TEXT.restrictedHint : hintWithShortcut(status.path || TEXT.localHint, shortcut)

  return (
    <>
      <Button
        ref={buttonRef}
        variant="ghost"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={APP_TEXT.labelled(TEXT.switcherLabel, hasFolder ? status.name : TEXT.localLabel)}
        title={title}
        onClick={() => setOpen(!isOpen)}
        className={BUTTON_CLASS}
      >
        <Icon />
        <span className="truncate max-sm:sr-only">{hasFolder ? status.name : TEXT.localLabel}</span>
        {isRestricted && <ShieldAlert className="text-warning" />}
        {status.problems.length > 0 && <AlertTriangle className="text-warning" />}
        <ChevronDown />
      </Button>
      {isOpen && <WorkspaceMenu anchorRef={buttonRef} status={status} storage={storage} isRestricted={isRestricted} onClose={closeMenu} />}
      {isGitOpen && <Suspense fallback={<DialogPending />}><GitPanel actions={storage.git} onTrust={storage.confirmTrust} /></Suspense>}
    </>
  )
}

export function StorageMenu({ storage }) {
  return storage ? <FolderStorage storage={storage} /> : <BrowserStorage />
}
