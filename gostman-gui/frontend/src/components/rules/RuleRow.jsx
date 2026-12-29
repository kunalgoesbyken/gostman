import { useState } from "react"
import { ChevronDown, ChevronRight, ChevronUp, Trash2 } from "lucide-react"
import { IconButton } from "../ui/button"
import { Checkbox } from "../ui/checkbox"

export function RuleRow({ rule, position, isLast, isLocked = false, label, switchLabel, text, summary, actions, children }) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <li className="border-b border-border">
      <div className="flex h-9 items-center gap-2 px-4">
        <Checkbox label={switchLabel} checked={!rule.disabled} disabled={isLocked} onChange={(event) => actions.updateRule(rule.id, { disabled: !event.target.checked })} />
        <span className="w-4 shrink-0 text-end font-mono text-3xs text-muted-foreground">{position}</span>
        <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)} className="flex min-w-0 flex-1 items-center gap-2 text-start text-xs">
          {isOpen ? <ChevronDown className="h-3.5 w-3.5 shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0 rtl:-scale-x-100" />}
          <span className="min-w-0 truncate text-foreground">{label}</span>
          {summary}
        </button>
        <IconButton label={text.moveUp} icon={ChevronUp} size="icon-xs" disabled={isLocked || position === 1} onClick={() => actions.moveRule(rule.id, -1)} />
        <IconButton label={text.moveDown} icon={ChevronDown} size="icon-xs" disabled={isLocked || isLast} onClick={() => actions.moveRule(rule.id, 1)} />
        <IconButton label={text.remove} icon={Trash2} size="icon-xs" disabled={isLocked} onClick={() => actions.removeRule(rule.id)} />
      </div>
      {isOpen && (
        <fieldset disabled={isLocked} className="min-w-0">
          {children}
        </fieldset>
      )}
    </li>
  )
}
