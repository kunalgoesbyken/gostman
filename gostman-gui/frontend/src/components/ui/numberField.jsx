import { useStateFor } from "../../hooks/useStateFor"
import { cn } from "../../lib/utils"
import { Input } from "./input"

const shown = (value, blank) => (value === blank ? "" : String(value))

const isWhole = (text, { min, max, blank }) => {
  if (text === "") return blank !== null
  const number = Number(text)
  return Number.isSafeInteger(number) && (number === blank || (number >= min && number <= max))
}

export function NumberField({ value, onCommit, min = 0, max = Number.MAX_SAFE_INTEGER, blank = 0, className, ...props }) {
  const [draft, setDraft] = useStateFor([value], shown(value, blank))
  const limits = { min, max, blank }

  const change = (event) => {
    const text = event.target.value
    setDraft(text)
    if (isWhole(text, limits)) onCommit(text === "" ? blank : Number(text))
    else if (Number(text) > max) onCommit(max)
  }

  return (
    <Input
      type="number"
      min={min}
      max={max === Number.MAX_SAFE_INTEGER ? undefined : max}
      value={draft}
      aria-invalid={!isWhole(draft, limits)}
      onChange={change}
      onBlur={() => setDraft(shown(value, blank))}
      className={cn("font-mono aria-[invalid=true]:border-destructive", className)}
      {...props}
    />
  )
}

export function LabeledNumberField({ label, ...props }) {
  return (
    <label className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
      {label}
      <NumberField className="w-20" {...props} />
    </label>
  )
}
