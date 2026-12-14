import { useId } from "react"
import { Checkbox } from "../ui/checkbox"
import { REQUEST_SETTINGS_TEXT as TEXT } from "../../lib/request/requestSettingsText"
import { HOSTED_RELAY_TIMEOUT_SECONDS } from "../../lib/request/timeout"
import { useUsesHostedRelay } from "../../lib/storage/relay"

const CHECKBOX_CLASS = "h-auto min-h-6 justify-start self-start py-0.5 text-start text-xs text-foreground"

export function NoTimeoutToggle({ checked, onChange }) {
  const isHosted = useUsesHostedRelay()
  const hintId = useId()

  return (
    <div>
      <Checkbox checked={checked} disabled={isHosted && !checked} onChange={(event) => onChange(event.target.checked)} aria-describedby={hintId} className={CHECKBOX_CLASS}>
        {TEXT.noTimeout}
      </Checkbox>
      <p id={hintId} className="ps-[1.375rem] text-2xs text-muted-foreground">
        {isHosted ? TEXT.noTimeoutHosted(HOSTED_RELAY_TIMEOUT_SECONDS) : TEXT.noTimeoutHint}
      </p>
    </div>
  )
}
