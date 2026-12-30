import { X } from "lucide-react"
import { IconButton } from "../ui/button"
import { Input } from "../ui/input"
import { Select } from "../ui/select"
import { FIELD_BODY, OP_EXISTS } from "../../lib/mock/mockServer"

export function ConditionRow({ condition, fields, ops, text, bodyHint, onChange, onRemove }) {
  const set = (changes) => onChange({ ...condition, ...changes })
  const isWholeBody = condition.field === FIELD_BODY && bodyHint
  return (
    <div className="grid grid-cols-[5.5rem_minmax(0,1fr)_6.5rem_minmax(0,1fr)_1.75rem] items-center gap-2">
      <Select value={condition.field} onChange={(event) => set({ field: event.target.value })} aria-label={text.conditionField}>
        {fields.map((field) => <option key={field} value={field}>{text.fields[field]}</option>)}
      </Select>
      <Input
        value={condition.name}
        onChange={(event) => set({ name: event.target.value })}
        placeholder={isWholeBody ? bodyHint : text.conditionName}
        title={isWholeBody ? bodyHint : undefined}
        aria-label={text.conditionName}
        className="font-mono"
      />
      <Select value={condition.op} onChange={(event) => set({ op: event.target.value })} aria-label={text.conditionOp}>
        {ops.map((op) => <option key={op} value={op}>{text.ops[op]}</option>)}
      </Select>
      <Input
        value={condition.value}
        disabled={condition.op === OP_EXISTS}
        onChange={(event) => set({ value: event.target.value })}
        placeholder={text.conditionValue}
        aria-label={text.conditionValue}
        className="font-mono"
      />
      <IconButton label={text.remove} icon={X} size="icon-xs" onClick={onRemove} />
    </div>
  )
}
