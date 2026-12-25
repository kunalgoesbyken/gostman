import { SectionLabel } from "../../ui/panel"
import { Select } from "../../ui/select"
import { TEXT_KINDS } from "../../../lib/response/response"
import { RESPONSE_TEXT } from "../../../lib/response/responseText"

export function ViewAs({ value, onChange }) {
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <SectionLabel>{RESPONSE_TEXT.viewAs}</SectionLabel>
      <Select aria-label={RESPONSE_TEXT.viewAs} value={value} onChange={(event) => onChange(event.target.value)} className="w-24">
        {TEXT_KINDS.map((kind) => <option key={kind} value={kind}>{RESPONSE_TEXT.viewAsKinds[kind]}</option>)}
      </Select>
    </div>
  )
}
