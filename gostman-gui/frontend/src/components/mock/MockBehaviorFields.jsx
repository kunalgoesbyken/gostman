import { Field } from "../ui/field"
import { NumberField } from "../ui/numberField"
import { Select } from "../ui/select"
import { EXAMPLE_FAULT_STATUS, FAULT_EMPTY, FAULT_RESET, FAULT_STATUS, HIGHEST_DELAY_MS, HIGHEST_PERCENT } from "../../lib/mock/mockServer"
import { STATUS_MAX } from "../../lib/request/httpStatus"
import { MOCK_TEXT } from "../../lib/mock/mockText"

export function NumberInput({ label, onChange, ...props }) {
  return <NumberField aria-label={label} onCommit={onChange} {...props} />
}

export function MockBehaviorFields({ value, onChange }) {
  const set = (changes) => onChange({ ...value, ...changes })
  const setFault = (changes) => set({ fault: { ...value.fault, ...changes } })
  const { fault } = value
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <Field label={MOCK_TEXT.delay}>
        <NumberInput label={MOCK_TEXT.delay} value={value.delayMs} max={HIGHEST_DELAY_MS} onChange={(delayMs) => set({ delayMs })} />
      </Field>
      <Field label={MOCK_TEXT.delayMax}>
        <NumberInput label={MOCK_TEXT.delayMax} value={value.delayMaxMs} max={HIGHEST_DELAY_MS} onChange={(delayMaxMs) => set({ delayMaxMs })} />
      </Field>
      <Field label={MOCK_TEXT.slowBody}>
        <NumberInput label={MOCK_TEXT.slowBody} value={value.slowBodyMs} max={HIGHEST_DELAY_MS} onChange={(slowBodyMs) => set({ slowBodyMs })} />
      </Field>
      <Field label={MOCK_TEXT.faultRate}>
        <NumberInput label={MOCK_TEXT.faultRate} value={fault.percent} max={HIGHEST_PERCENT} onChange={(percent) => setFault({ percent })} />
      </Field>
      <Field label={MOCK_TEXT.faultKind}>
        <Select value={fault.kind} onChange={(event) => setFault({ kind: event.target.value })} aria-label={MOCK_TEXT.faultKind}>
          {[FAULT_STATUS, FAULT_RESET, FAULT_EMPTY].map((kind) => (
            <option key={kind} value={kind}>{MOCK_TEXT.faultKinds[kind]}</option>
          ))}
        </Select>
      </Field>
      {fault.kind === FAULT_STATUS && (
        <Field label={MOCK_TEXT.faultStatus}>
          <NumberInput label={MOCK_TEXT.faultStatus} value={fault.status} max={STATUS_MAX} placeholder={EXAMPLE_FAULT_STATUS} onChange={(status) => setFault({ status })} />
        </Field>
      )}
    </div>
  )
}
