import { InfoTip } from "../ui/infoTip"
import { Switch } from "../ui/switch"
import { ENVIRONMENT_TEXT as TEXT } from "../../lib/variables/environmentText"
import { forgetApproval } from "../../lib/run/protectedGuard"

export function ProtectedToggle({ environment, onChange }) {
  const change = (isProtected) => {
    onChange(isProtected)
    forgetApproval(environment.id)
  }
  return (
    <span className="flex items-center gap-1">
      <Switch checked={environment.protected === true} label={TEXT.protectedLabel} onCheckedChange={change}>{TEXT.protectedLabel}</Switch>
      <InfoTip text={TEXT.protectedHint} />
    </span>
  )
}
