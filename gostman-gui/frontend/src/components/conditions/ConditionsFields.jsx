import { Field } from "../ui/field"
import { Input } from "../ui/input"
import { Select } from "../ui/select"
import { CONDITIONS_CUSTOM, CONDITIONS_INHERIT, CONDITIONS_LIMITS, CONDITIONS_NONE, conditionsChoices, conditionsSummary, normalizeNetworkConditions, profileOf, withPreset } from "../../lib/conditions/conditions"
import { CONDITIONS_TEXT as TEXT } from "../../lib/conditions/conditionsText"

const NUMBER_FIELDS = [
  { name: "latencyMs", limit: CONDITIONS_LIMITS.latencyMs, get label() { return TEXT.latency } },
  { name: "downKbps", limit: CONDITIONS_LIMITS.kbps, get label() { return TEXT.download } },
  { name: "upKbps", limit: CONDITIONS_LIMITS.kbps, get label() { return TEXT.upload } },
  { name: "dropRate", limit: CONDITIONS_LIMITS.dropRate, get label() { return TEXT.dropRate } },
]

const toWholeNumber = (text) => Math.max(0, Math.trunc(Number(text)) || 0)

const RUN_FIELD_CLASS = "w-24 font-mono"

export function ConditionsBar({ value, unsetLabel, label, disabled, onChange }) {
  const conditions = normalizeNetworkConditions(value)
  const choices = conditionsChoices(unsetLabel)

  return (
    <>
      <label className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
        {label}
        <span className="w-40">
          <Select value={conditions.preset} disabled={disabled} onChange={(event) => onChange(withPreset(conditions, event.target.value))}>
            {choices.map((choice) => (
              <option key={choice.value} value={choice.value}>{choice.label}</option>
            ))}
          </Select>
        </span>
      </label>
      {conditions.preset === CONDITIONS_CUSTOM && NUMBER_FIELDS.map(({ name, limit, label: fieldLabel }) => (
        <label key={name} className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
          {fieldLabel}
          <Input
            type="number"
            min={0}
            max={limit}
            value={conditions[name] || ""}
            placeholder="0"
            disabled={disabled}
            onChange={(event) => onChange(normalizeNetworkConditions({ ...conditions, [name]: toWholeNumber(event.target.value) }))}
            dir="ltr"
            className={RUN_FIELD_CLASS}
          />
        </label>
      ))}
    </>
  )
}

export function ConditionsFields({ value, unsetLabel, label = TEXT.label, onChange }) {
  const conditions = normalizeNetworkConditions(value)
  const choices = conditionsChoices(unsetLabel)
  const profile = profileOf(conditions)
  const isShown = conditions.preset !== CONDITIONS_INHERIT && conditions.preset !== CONDITIONS_NONE

  return (
    <>
      <Field label={label}>
        <Select value={conditions.preset} onChange={(event) => onChange(withPreset(conditions, event.target.value))}>
          {choices.map((choice) => (
            <option key={choice.value} value={choice.value}>{choice.label}</option>
          ))}
        </Select>
      </Field>
      {conditions.preset === CONDITIONS_CUSTOM && NUMBER_FIELDS.map(({ name, limit, label: fieldLabel }) => (
        <Field key={name} label={fieldLabel}>
          <Input
            type="number"
            min={0}
            max={limit}
            value={conditions[name] || ""}
            placeholder="0"
            onChange={(event) => onChange(normalizeNetworkConditions({ ...conditions, [name]: toWholeNumber(event.target.value) }))}
            dir="ltr"
            className="font-mono"
          />
        </Field>
      ))}
      {isShown && <p className="text-xs text-muted-foreground">{conditionsSummary(profile)}</p>}
    </>
  )
}
