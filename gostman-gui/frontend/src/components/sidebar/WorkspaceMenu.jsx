import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { AlertTriangle, Check, Download, ExternalLink, Folder, FolderOpen, GitBranch, HardDrive, Pencil, Pin, PinOff, RefreshCw, Save, ShieldCheck, Trash2, X } from "lucide-react"
import { IconButton } from "../ui/button"
import { SectionLabel } from "../ui/panel"
import { alignInline } from "../../hooks/direction"
import { useFocusReturn } from "../../hooks/useFocusReturn"
import { openGit } from "../../lib/git/gitSession"
import { CLOSING_KEYS, menuTargetIndex } from "../../lib/tree/menuKeys"
import { isOpenMenuOpener } from "../../lib/tree/menuOpener"
import { APP_TEXT } from "../../lib/appText"
import { WORKSPACE_TEXT as TEXT } from "../../lib/storage/workspaceText"
import { cn } from "../../lib/utils"

const VIEWPORT_MARGIN = 8

const clamp = (start, size, viewport) => Math.max(VIEWPORT_MARGIN, Math.min(start, viewport - size - VIEWPORT_MARGIN))

function WorkspaceRow({ entry, storage, onClose }) {
  const Icon = entry.current ? Check : Folder
  const select = () => {
    onClose()
    if (!entry.current) storage.reopen(entry.path)
  }
  const closeThen = (run) => {
    onClose()
    run()
  }
  return (
    <div role="presentation" className={cn("group flex items-center gap-1 ps-3 pe-1 hover:bg-accent", entry.current && "bg-accent/60")}>
      <button
        type="button"
        role="menuitem"
        title={entry.path}
        aria-current={entry.current ? "true" : undefined}
        onClick={select}
        className="flex h-10 min-w-0 flex-1 items-center gap-2 text-start"
      >
        <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-medium">{entry.name}</span>
          <span className={cn("block truncate text-2xs", entry.missing ? "text-warning" : "text-muted-foreground")}>
            {entry.missing ? TEXT.missing : entry.path}
          </span>
        </span>
      </button>
      <IconButton
        role="menuitem"
        size="icon-xs"
        label={APP_TEXT.labelled(entry.pinned ? TEXT.unpin : TEXT.pin, entry.name)}
        icon={entry.pinned ? PinOff : Pin}
        onClick={() => storage.pin(entry.path, !entry.pinned)}
      />
      <IconButton role="menuitem" size="icon-xs" label={APP_TEXT.labelled(TEXT.rename, entry.name)} icon={Pencil} onClick={() => closeThen(() => storage.promptRename(entry))} />
      {!entry.missing && <IconButton role="menuitem" size="icon-xs" label={APP_TEXT.labelled(TEXT.reveal, entry.name)} icon={ExternalLink} onClick={() => closeThen(() => storage.reveal(entry.path))} />}
      {!entry.current && <IconButton role="menuitem" size="icon-xs" label={APP_TEXT.labelled(TEXT.forget, entry.name)} icon={Trash2} onClick={() => closeThen(() => storage.confirmForget(entry))} />}
    </div>
  )
}

function ComputerRow({ isCurrent, storage, onClose }) {
  const select = () => {
    onClose()
    if (!isCurrent) storage.close()
  }
  return (
    <button
      type="button"
      role="menuitem"
      title={TEXT.localHint}
      aria-current={isCurrent ? "true" : undefined}
      onClick={select}
      className={cn("flex h-10 w-full items-center gap-2 px-3 text-start hover:bg-accent", isCurrent && "bg-accent/60")}
    >
      {isCurrent ? <Check className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /> : <HardDrive className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
      <span className="truncate text-xs font-medium">{TEXT.thisComputer}</span>
    </button>
  )
}

function ActionRow({ action, onClose }) {
  const Icon = action.icon
  const run = () => {
    onClose()
    action.run()
  }
  return (
    <button type="button" role="menuitem" disabled={action.disabled} onClick={run} className="flex h-8 w-full items-center gap-2 px-3 text-start text-xs hover:bg-accent disabled:pointer-events-none disabled:opacity-40">
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{action.label}</span>
    </button>
  )
}

function footerActions(status, storage, isRestricted) {
  const hasFolder = status.path !== ""
  const problems = status.problems.length === 0 ? [] : [{
    id: "problems",
    label: TEXT.problems(status.problems.length),
    icon: AlertTriangle,
    run: () => storage.showProblems(status.problems),
  }]
  const trust = isRestricted ? [{ id: "trust", label: TEXT.trust, icon: ShieldCheck, run: storage.confirmTrust }] : []
  return [
    ...trust,
    { id: "open", label: TEXT.openFolder, icon: FolderOpen, run: storage.openFolder },
    { id: "save", label: TEXT.saveToFolder, icon: Save, run: storage.saveToFolder },
    { id: "clone", label: TEXT.clone, icon: Download, run: storage.promptClone },
    { id: "git", label: TEXT.git, icon: GitBranch, disabled: !hasFolder, run: openGit },
    { id: "reload", label: TEXT.reload, icon: RefreshCw, disabled: !hasFolder, run: storage.reload },
    ...problems,
    { id: "close", label: TEXT.close, icon: X, disabled: !hasFolder, run: storage.close },
  ]
}

function groupsOf(workspaces) {
  const pinned = workspaces.filter((entry) => entry.pinned)
  const recent = workspaces.filter((entry) => !entry.pinned)
  return [
    { id: "pinned", title: TEXT.pinned, entries: pinned },
    { id: "recent", title: TEXT.recent, entries: recent },
  ].filter((group) => group.entries.length > 0)
}

export function WorkspaceMenu({ anchor, status, storage, isRestricted, onClose }) {
  const menuRef = useRef(null)
  const [placement, setPlacement] = useState(null)
  const groups = groupsOf(status.workspaces)
  useFocusReturn()

  useLayoutEffect(() => {
    const { width, height } = menuRef.current.getBoundingClientRect()
    setPlacement({ left: clamp(alignInline(anchor.x, width), width, window.innerWidth), top: clamp(anchor.y, height, window.innerHeight) })
    menuRef.current.querySelector("button[aria-current], button:not(:disabled)")?.focus()
  }, [anchor])

  useEffect(() => {
    const closeWhenOutside = (event) => {
      if (menuRef.current.contains(event.target) || isOpenMenuOpener(event.target)) return
      onClose()
    }
    window.addEventListener("pointerdown", closeWhenOutside)
    window.addEventListener("resize", onClose)
    return () => {
      window.removeEventListener("pointerdown", closeWhenOutside)
      window.removeEventListener("resize", onClose)
    }
  }, [onClose])

  const handleKeyDown = (event) => {
    if (CLOSING_KEYS.includes(event.key)) {
      event.preventDefault()
      event.stopPropagation()
      onClose()
      return
    }
    const buttons = Array.from(menuRef.current.querySelectorAll("button:not(:disabled)"))
    const next = menuTargetIndex(event.key, buttons.indexOf(document.activeElement), buttons.length)
    if (next < 0) return
    event.preventDefault()
    buttons[next]?.focus()
  }

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={TEXT.switcherLabel}
      data-surface="menu"
      onKeyDown={handleKeyDown}
      style={placement || { left: 0, top: 0, visibility: "hidden" }}
      className="fixed z-50 flex max-h-[min(32rem,calc(100dvh-4rem))] w-[min(23rem,calc(100vw-1rem))] flex-col overflow-y-auto rounded-md border border-border bg-background py-1 shadow-lg"
    >
      <ComputerRow isCurrent={status.path === ""} storage={storage} onClose={onClose} />
      {groups.length === 0 && <p className="px-3 py-2 text-xs text-muted-foreground">{TEXT.noWorkspaces}</p>}
      {groups.map((group) => (
        <div key={group.id} role="presentation">
          <SectionLabel className="block truncate px-3 pb-1 pt-2">{group.title}</SectionLabel>
          {group.entries.map((entry) => <WorkspaceRow key={entry.path} entry={entry} storage={storage} onClose={onClose} />)}
        </div>
      ))}
      <div role="presentation" className="mt-1 border-t border-border pt-1">
        {footerActions(status, storage, isRestricted).map((action) => <ActionRow key={action.id} action={action} onClose={onClose} />)}
      </div>
    </div>,
    document.body
  )
}
