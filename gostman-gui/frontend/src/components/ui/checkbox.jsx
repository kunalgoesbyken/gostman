import { useId } from "react"
import { cn } from "../../lib/utils"

export function Checkbox({ label, children, className, ...props }) {
  return (
    <label className={cn("flex h-6 min-w-6 shrink-0 items-center justify-center gap-2 text-xs text-muted-foreground", className)}>
      <input type="checkbox" aria-label={children ? undefined : label} className="h-3.5 w-3.5 accent-primary" {...props} />
      {children}
    </label>
  )
}

export function CheckboxWithHint({ label, hint, checked, disabled, onChange }) {
  const hintId = useId()

  return (
    <div>
      <Checkbox checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} aria-describedby={hintId} className="h-auto min-h-6 justify-start py-0.5 text-start text-xs text-foreground">
        {label}
      </Checkbox>
      <p id={hintId} className="ps-[1.375rem] text-2xs text-muted-foreground">{hint}</p>
    </div>
  )
}
