import { ChevronDown } from "lucide-react"
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { SectionLabel } from "./panel"
import { alignInline } from "../../lib/shell/direction"
import { useFocusReturn } from "../../hooks/useFocusReturn"
import { CLOSING_KEYS, menuTargetIndex } from "../../lib/tree/menuKeys"
import { insideViewport } from "../../lib/shell/layout"
import { isOpenMenuOpener } from "../../lib/tree/menuOpener"
import { cn } from "../../lib/utils"
import { HOVER_FILL } from "./interactive"

const INDENT_STEP_PX = 12
const BASE_PADDING_PX = 12
const MAX_INDENT_LEVELS = 8

function MenuItem({ item, onClose }) {
  const Icon = item.icon
  const [isExpanded, setIsExpanded] = useState(false)
  const hasChildren = Boolean(item.items)
  const handleClick = () => {
    if (hasChildren) {
      setIsExpanded(!isExpanded)
      return
    }
    item.onSelect()
    if (!item.keepOpen) onClose()
  }
  return (
    <>
      <button
        type="button"
        role="menuitem"
        tabIndex={-1}
        disabled={item.disabled}
        aria-haspopup={hasChildren ? "menu" : undefined}
        aria-expanded={hasChildren ? isExpanded : undefined}
        onClick={handleClick}
        title={item.label}
        style={{ paddingInlineStart: BASE_PADDING_PX + Math.min(item.indent || 0, MAX_INDENT_LEVELS) * INDENT_STEP_PX }}
        className={cn(
          `flex h-7 w-full items-center gap-2 pe-3 text-start text-xs ${HOVER_FILL} disabled:pointer-events-none disabled:opacity-40`,
          item.destructive && "text-destructive",
          item.separated && "mt-1 border-t border-border"
        )}
      >
        {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
        <span className="truncate">{item.label}</span>
        {item.detail && <span className="ms-auto shrink-0 text-muted-foreground">{item.detail}</span>}
        {item.shortcut && <kbd className="ms-auto">{item.shortcut}</kbd>}
        {hasChildren && <ChevronDown className={cn("ms-auto h-3.5 w-3.5 shrink-0", isExpanded && "rotate-180")} />}
      </button>
      {hasChildren && isExpanded && item.items.map((child) => <MenuItem key={child.id} item={{ ...child, indent: (item.indent || 0) + 1 }} onClose={onClose} />)}
    </>
  )
}

function MenuHeading({ item }) {
  return <SectionLabel role="presentation" className="block truncate px-3 pb-1 pt-2" title={item.label}>{item.label}</SectionLabel>
}

function MenuNote({ item }) {
  return <p id={item.id} role="presentation" className="mt-1 border-t border-border px-3 py-1.5 text-xs text-muted-foreground">{item.label}</p>
}

const rowOf = (item, onClose) => {
  if (item.heading) return <MenuHeading key={item.id} item={item} />
  if (item.note) return <MenuNote key={item.id} item={item} />
  return <MenuItem key={item.id} item={item} onClose={onClose} />
}

export function ContextMenu({ position, title, items, onClose }) {
  const menuRef = useRef(null)
  const [placement, setPlacement] = useState(null)
  useFocusReturn()

  useLayoutEffect(() => {
    const menu = menuRef.current
    const place = () => {
      const { width, height } = menu.getBoundingClientRect()
      const left = insideViewport(alignInline(position.x, width), width, window.innerWidth)
      const top = insideViewport(position.y, height, window.innerHeight)
      setPlacement((current) => (current && current.left === left && current.top === top ? current : { left, top }))
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(menu)
    return () => observer.disconnect()
  }, [position, items])

  useEffect(() => {
    if (!placement || menuRef.current.contains(document.activeElement)) return
    menuRef.current.querySelector("button:not(:disabled)")?.focus()
  }, [placement])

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
      aria-label={title || undefined}
      aria-describedby={items.find((item) => item.note)?.id}
      data-surface="menu"
      onKeyDown={handleKeyDown}
      style={placement || { left: 0, top: 0, visibility: "hidden" }}
      className="fixed z-50 max-h-[calc(100dvh-1rem)] w-max min-w-56 max-w-[min(24rem,calc(100vw-1rem))] overflow-y-auto rounded-md border border-border bg-background py-1 shadow-lg"
    >
      {title && <SectionLabel className="block truncate px-3 py-1" title={title}>{title}</SectionLabel>}
      {items.map((item) => rowOf(item, onClose))}
    </div>,
    document.body
  )
}
