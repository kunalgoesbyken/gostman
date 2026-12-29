import { CheckboxWithHint } from "../ui/checkbox"
import { REQUEST_SETTINGS_TEXT as TEXT } from "../../lib/request/requestSettingsText"
import { HOSTED_RELAY_TIMEOUT_SECONDS } from "../../lib/request/timeout"
import { useUsesHostedRelay } from "../../lib/storage/relay"

export function NoTimeoutToggle({ checked, onChange }) {
  const isHosted = useUsesHostedRelay()

  return (
    <CheckboxWithHint
      label={TEXT.noTimeout}
      hint={isHosted ? TEXT.noTimeoutHosted(HOSTED_RELAY_TIMEOUT_SECONDS) : TEXT.noTimeoutHint}
      checked={checked}
      disabled={isHosted && !checked}
      onChange={onChange}
    />
  )
}
