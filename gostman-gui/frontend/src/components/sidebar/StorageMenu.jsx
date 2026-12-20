import { Suspense, useCallback, useEffect, useRef } from "react"
import { AlertTriangle, ChevronDown, Folder, HardDrive, ShieldAlert } from "lucide-react"
import { Button, ICON_ONLY_BELOW_MD } from "../ui/button"
import { DialogPending } from "../ui/dialog"
import { WorkspaceMenu } from "./WorkspaceMenu"
import { inlineStart } from "../../lib/shell/direction"
import { useShortcutLabel } from "../../hooks/useShortcuts"
import { hintWithShortcut } from "../../lib/shell/shortcuts"
import { APP_TEXT } from "../../lib/appText"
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
  const showAlert = useAppStore((s) => s.showAlert)
  return (
    <Button variant="ghost" title={TEXT.browserHint} onClick={() => showAlert(TEXT.browserLabel, TEXT.browserHint)} className={cn(BUTTON_CLASS, ICON_ONLY_BELOW_MD)}>
      <HardDrive />
      <span className="truncate max-md:sr-only">{TEXT.browserLabel}</span>
    </Button>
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
  const rect = isOpen ? buttonRef.current?.getBoundingClientRect() : null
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
      {rect && <WorkspaceMenu anchor={{ x: inlineStart(rect), y: rect.bottom }} status={status} storage={storage} isRestricted={isRestricted} onClose={closeMenu} />}
      {isGitOpen && <Suspense fallback={<DialogPending />}><GitPanel actions={storage.git} onTrust={storage.confirmTrust} /></Suspense>}
    </>
  )
}

export function StorageMenu({ storage }) {
  return storage ? <FolderStorage storage={storage} /> : <BrowserStorage />
}
