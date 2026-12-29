import * as React from "react"
import { createPortal } from "react-dom"
import { Check, ChevronDown } from "lucide-react"
import { cn } from "../../lib/utils"
import { CONTROL_BASE, CONTROL_SIZES } from "./input"
import { SectionLabel } from "./panel"
import { findByPrefix, isTypedCharacter } from "../../lib/tree/typeahead"
import { useTypeahead } from "../../hooks/useTypeahead"
import { HIGHLIGHT } from "./interactive"
import { VIEWPORT_MARGIN, insideViewport } from "../../lib/shell/layout"

const LIST_GAP = 4
const MAX_LIST_HEIGHT = 320
const STEPS = { ArrowDown: 1, ArrowUp: -1 }
const CONFIRM_KEYS = ["Enter", " "]
const EDGE_KEYS = ["Home", "End"]

const textOf = (node) => React.Children.toArray(node).join("")

function readEntries(children, group = "") {
  return React.Children.toArray(children).flatMap((child) => {
    if (!React.isValidElement(child)) return []
    if (child.type === React.Fragment) return readEntries(child.props.children, group)
    if (child.type === "optgroup") return readEntries(child.props.children, child.props.label || "")
    if (child.type !== "option") return []
    const label = textOf(child.props.children)
    return [{ value: String(child.props.value ?? label), label, group, disabled: Boolean(child.props.disabled), icon: child.props.icon, lang: child.props.lang }]
  })
}

export const LIST_CLASS = "fixed z-50 overflow-y-auto rounded-md border border-border bg-background py-1 shadow-lg"

export function placeBelow(anchor) {
  const { left, top, bottom, width } = anchor.getBoundingClientRect()
  const below = window.innerHeight - bottom - VIEWPORT_MARGIN
  const above = top - VIEWPORT_MARGIN
  const opensUp = below < Math.min(MAX_LIST_HEIGHT, 160) && above > below
  const maxHeight = Math.min(MAX_LIST_HEIGHT, opensUp ? above : below) - LIST_GAP
  const placedLeft = insideViewport(left, width, window.innerWidth)
  return {
    left: placedLeft,
    minWidth: width,
    maxWidth: window.innerWidth - placedLeft - VIEWPORT_MARGIN,
    maxHeight,
    ...(opensUp ? { bottom: window.innerHeight - top + LIST_GAP } : { top: bottom + LIST_GAP }),
  }
}

export function useDismiss(isOpen, close, anchorRef, listRef) {
  React.useEffect(() => {
    if (!isOpen) return undefined
    const isInside = (target) => anchorRef.current?.contains(target) || listRef.current?.contains(target)
    const closeWhenOutside = (event) => {
      if (!isInside(event.target)) close()
    }
    const closeWhenMoved = (event) => {
      if (event.target !== anchorRef.current && event.target.contains(anchorRef.current)) close()
    }
    window.addEventListener("pointerdown", closeWhenOutside)
    window.addEventListener("resize", close)
    window.addEventListener("scroll", closeWhenMoved, true)
    return () => {
      window.removeEventListener("pointerdown", closeWhenOutside)
      window.removeEventListener("resize", close)
      window.removeEventListener("scroll", closeWhenMoved, true)
    }
  }, [isOpen, close, anchorRef, listRef])
}

function OptionIcon({ icon }) {
  return <span className="flex h-3.5 min-w-3.5 shrink-0 items-center justify-center text-muted-foreground">{icon}</span>
}

export function OptionRow({ id, entry, isSelected, isActive, hasIcons = false, onChoose, onPoint }) {
  return (
    <div
      id={id}
      role="option"
      aria-selected={isSelected}
      aria-disabled={entry.disabled}
      title={entry.label}
      lang={entry.lang}
      ref={(element) => {
        if (isActive) element?.scrollIntoView({ block: "nearest" })
      }}
      onMouseDown={(event) => event.preventDefault()}
      onClick={entry.disabled ? undefined : onChoose}
      onMouseMove={onPoint}
      className={cn(
        "flex h-7 cursor-default items-center gap-2 ps-2 pe-3 text-xs",
        entry.disabled ? "opacity-40" : "text-foreground",
        isActive && !entry.disabled && HIGHLIGHT
      )}
    >
      <Check className={cn("h-3.5 w-3.5 shrink-0", !isSelected && "invisible")} />
      {hasIcons && <OptionIcon icon={entry.icon} />}
      <span className="truncate">{entry.label}</span>
    </div>
  )
}

const Select = React.forwardRef(function Select(
  { className, children, controlSize = "sm", value, onChange, notifyReselect = false, disabled, title, dir, ...props },
  forwardedRef
) {
  const entries = React.useMemo(() => readEntries(children), [children])
  const [placement, setPlacement] = React.useState(null)
  const [activeIndex, setActiveIndex] = React.useState(-1)
  const anchorRef = React.useRef(null)
  const listRef = React.useRef(null)
  const listId = React.useId()
  const typeahead = useTypeahead()
  const optionId = (index) => `${listId}-${index}`

  const isOpen = placement !== null
  const selectedIndex = entries.findIndex((entry) => entry.value === String(value ?? ""))
  const selected = entries[selectedIndex]
  const hasIcons = entries.some((entry) => entry.icon)

  const close = React.useCallback(() => setPlacement(null), [])
  useDismiss(isOpen, close, anchorRef, listRef)

  const open = () => {
    setActiveIndex(selectedIndex)
    setPlacement(placeBelow(anchorRef.current))
  }

  const choose = (entry) => {
    close()
    if (notifyReselect || entry.value !== String(value ?? "")) onChange?.({ target: { value: entry.value } })
  }

  const enabledIndexes = () => entries.map((entry, index) => (entry.disabled ? -1 : index)).filter((index) => index !== -1)

  const moveActive = (step) => {
    const enabled = enabledIndexes()
    if (enabled.length === 0) return
    const position = enabled.indexOf(activeIndex)
    setActiveIndex(enabled[(position + step + enabled.length) % enabled.length])
  }

  const jumpTo = (character) => {
    const labels = entries.map((entry) => (entry.disabled ? null : entry.label))
    const index = findByPrefix(labels, isOpen ? activeIndex : selectedIndex, typeahead.type(character))
    if (index < 0) return
    if (isOpen) setActiveIndex(index)
    else choose(entries[index])
  }

  const handleOpenKey = (event) => {
    if (event.key === "Escape") {
      event.stopPropagation()
      close()
      return true
    }
    if (event.key === "Tab") {
      close()
      return true
    }
    if (!EDGE_KEYS.includes(event.key)) return false
    event.preventDefault()
    const enabled = enabledIndexes()
    setActiveIndex(event.key === "Home" ? enabled[0] : enabled.at(-1))
    return true
  }

  const handleKeyDown = (event) => {
    if (isOpen && handleOpenKey(event)) return
    if (isTypedCharacter(event, typeahead.isTyping())) {
      event.preventDefault()
      jumpTo(event.key)
      return
    }
    if (STEPS[event.key]) {
      event.preventDefault()
      if (isOpen) moveActive(STEPS[event.key])
      else open()
      return
    }
    if (!CONFIRM_KEYS.includes(event.key)) return
    event.preventDefault()
    if (!isOpen) open()
    else if (entries[activeIndex]) choose(entries[activeIndex])
  }

  const assignRef = (element) => {
    anchorRef.current = element
    if (typeof forwardedRef === "function") forwardedRef(element)
    else if (forwardedRef) forwardedRef.current = element
  }

  return (
    <div dir={dir} className="min-w-0">
      <button
        type="button"
        role="combobox"
        ref={assignRef}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listId : undefined}
        aria-activedescendant={isOpen && activeIndex >= 0 ? optionId(activeIndex) : undefined}
        title={title || selected?.label}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true })
          if (isOpen) close()
          else open()
        }}
        onKeyDown={handleKeyDown}
        className={cn(CONTROL_BASE, CONTROL_SIZES[controlSize], "relative flex max-w-full items-center gap-2 pe-7 text-start", className)}
        {...props}
      >
        {selected?.icon && <OptionIcon icon={selected.icon} />}
        <span className="truncate" lang={selected?.lang}>{selected ? selected.label : String(value ?? "")}</span>
        <ChevronDown className="pointer-events-none absolute end-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
      </button>
      {isOpen && createPortal(
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={props["aria-label"] || title}
          data-surface="menu"
          dir={dir}
          style={placement}
          className={LIST_CLASS}
        >
          {entries.map((entry, index) => (
            <React.Fragment key={`${entry.group}\n${entry.value}`}>
              {entry.group && entry.group !== entries[index - 1]?.group && (
                <SectionLabel className="block truncate px-3 pb-1 pt-2">{entry.group}</SectionLabel>
              )}
              <OptionRow
                id={optionId(index)}
                entry={entry}
                isSelected={index === selectedIndex}
                isActive={index === activeIndex}
                hasIcons={hasIcons}
                onChoose={() => choose(entry)}
                onPoint={() => setActiveIndex(index)}
              />
            </React.Fragment>
          ))}
        </div>,
        document.body
      )}
    </div>
  )
})

export { Select }
