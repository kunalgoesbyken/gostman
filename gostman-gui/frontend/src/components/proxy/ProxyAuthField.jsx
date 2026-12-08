import { Field } from "../ui/field"
import { Select } from "../ui/select"
import { PROXY_AUTH_NONE } from "../../lib/auth/network"
import { proxyAuthChoices } from "../../lib/proxy/proxy"
import { PROXY_TEXT as TEXT } from "../../lib/proxy/proxyText"

export function ProxyAuthField({ value, onChange }) {
  return (
    <>
      <Field label={TEXT.authLabel}>
        <Select value={value} onChange={(event) => onChange(event.target.value)}>
          {proxyAuthChoices().map((choice) => (
            <option key={choice.value} value={choice.value}>{choice.label}</option>
          ))}
        </Select>
      </Field>
      {value !== PROXY_AUTH_NONE && <p className="text-xs text-muted-foreground">{TEXT.authHints[value]}</p>}
    </>
  )
}
