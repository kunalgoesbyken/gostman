import { useMemo, useState } from "react"
import { EyeOff, SlidersHorizontal, TextCursorInput, X } from "lucide-react"
import { BulkEditor, ModeSwitch, ROW_GRID, ROW_STACK, ROW_TOGGLE } from "../request/KeyValueEditor"
import { ScopeMark, hasScopeMark } from "./ScopeMark"
import { VariableInput } from "./VariableInput"
import { VariableValueField } from "./VariableValueField"
import { Checkbox } from "../ui/checkbox"
import { Field } from "../ui/field"
import { IconButton } from "../ui/button"
import { Input } from "../ui/input"
import { InfoTip } from "../ui/infoTip"
import { PanelBody, SectionLabel } from "../ui/panel"
import { Select } from "../ui/select"
import { isBlankRow, isSentRow, rowName, serializeRows } from "../../lib/request/rows"
import { updatePreferences, usePreferences } from "../../lib/appearance/preferences"
import { BOOLEAN_FALSE, BOOLEAN_TRUE, PROBLEM_REQUIRED, TYPE_BOOLEAN, TYPE_ENUM, TYPE_NONE, VARIABLE_TYPES, keepRowSettings, problemOf, problemText, typeOf, typedValue, usesCheckbox } from "../../lib/variables/requestVariables"
import { hiddenNamesShown, isFormField, isShownDespiteHidden } from "../../lib/variables/variablesForm"
import { KEY_VALUE_TEXT } from "../../lib/request/keyValueText"
import { REQUEST_TABS_TEXT } from "../../lib/request/requestTabsText"
import { REQUEST_VARIABLES_TEXT } from "../../lib/variables/requestVariablesText"
import { VARIABLE_TEXT } from "../../lib/variables/variablesText"
import { VARIABLES_PANEL_TEXT as TEXT } from "../../lib/variables/variablesPanelText"
import { selectResolvedVariables, useAppStore } from "../../store/appStore"
import { cn } from "../../lib/utils"

const COLUMNS = "grid-cols-[1.5rem_minmax(0,1fr)_7.5rem_minmax(0,1.5fr)_1.25rem_1.75rem_1.75rem]"
const HIDDEN_VALUE = "••••••"
const REQUEST_SOURCE = "request"
const NONE_OPEN = -1

const draftRow = () => ({ key: "", value: "", enabled: true })

const typeName = (type) => REQUEST_VARIABLES_TEXT.types[type || "none"]

const hasFieldSettings = (row) => Boolean(row.label || row.help || row.placeholder || row.choices || row.required || row.hidden)

const isEmptyRow = (row) => isBlankRow(row) && !hasFieldSettings(row) && typeOf(row) === TYPE_NONE

function ColumnLabels() {
  return (
    <div className={cn(ROW_GRID, "h-6", COLUMNS)}>
      <span />
      <SectionLabel>{REQUEST_TABS_TEXT.variableLabel}</SectionLabel>
      <span className="flex items-center gap-1">
        <SectionLabel>{TEXT.type}</SectionLabel>
        <InfoTip text={REQUEST_VARIABLES_TEXT.typeHint} />
      </span>
      <SectionLabel>{TEXT.value}</SectionLabel>
      <span />
      <span />
      <span />
    </div>
  )
}

function FieldOptions({ row, shownNames, onChange }) {
  const type = typeOf(row)
  return (
    <div className="ms-8 mb-2 mt-1 flex max-w-xl flex-col gap-2 border-s border-border ps-3">
      {!row.enabled && <p className="text-2xs text-muted-foreground">{TEXT.offOptions}</p>}
      <fieldset disabled={!row.enabled} className={cn("flex min-w-0 flex-col gap-2", !row.enabled && "opacity-50")}>
        <Field label={TEXT.label}>
          <Input value={row.label ?? ""} placeholder={TEXT.labelPlaceholder} onChange={(event) => onChange({ label: event.target.value })} />
        </Field>
        <Field label={TEXT.help}>
          <Input value={row.help ?? ""} placeholder={TEXT.helpPlaceholder} onChange={(event) => onChange({ help: event.target.value })} />
        </Field>
        {type !== TYPE_BOOLEAN && (
          <Field label={TEXT.placeholder}>
            <Input value={row.placeholder ?? ""} placeholder={TEXT.placeholderPlaceholder} onChange={(event) => onChange({ placeholder: event.target.value })} />
          </Field>
        )}
        {type === TYPE_ENUM && (
          <Field label={TEXT.choices}>
            <Input value={row.choices ?? ""} placeholder={TEXT.choicesPlaceholder} onChange={(event) => onChange({ choices: event.target.value })} className="font-mono" />
          </Field>
        )}
        <div className="flex flex-wrap gap-x-4">
          {type !== TYPE_BOOLEAN && (
            <Checkbox checked={row.required === true} onChange={(event) => onChange({ required: event.target.checked })}>{TEXT.required}</Checkbox>
          )}
          <span className="flex items-center gap-1">
            <Checkbox checked={row.hidden !== true} onChange={(event) => onChange({ hidden: !event.target.checked })}>{TEXT.inForm}</Checkbox>
            <InfoTip text={TEXT.inFormHint} />
          </span>
        </div>
        {isShownDespiteHidden(row, shownNames) && <p className="text-2xs text-muted-foreground">{TEXT.shownDespiteHidden}</p>}
      </fieldset>
    </div>
  )
}

function FormMark({ row, shownNames }) {
  if (!isSentRow(row)) return <span />
  const isShown = isFormField(row, shownNames)
  const label = isShownDespiteHidden(row, shownNames) ? TEXT.markShownDespiteHidden : isShown ? TEXT.markShown : TEXT.markHidden
  const Icon = isShown ? TextCursorInput : EyeOff
  return (
    <span role="img" aria-label={label} title={label} className="flex items-center justify-center text-muted-foreground">
      <Icon aria-hidden="true" className="h-3.5 w-3.5" />
    </span>
  )
}

function ValueCell({ row, onChange }) {
  if (!usesCheckbox(row)) return <VariableValueField row={row} label={TEXT.value} onChange={onChange} />
  return (
    <Select value={typedValue(row) === true ? BOOLEAN_TRUE : BOOLEAN_FALSE} onChange={(event) => onChange({ value: event.target.value })} aria-label={TEXT.value} className="font-mono">
      <option value={BOOLEAN_TRUE}>{BOOLEAN_TRUE}</option>
      <option value={BOOLEAN_FALSE}>{BOOLEAN_FALSE}</option>
    </Select>
  )
}

function VariableRow({ row, isDraft, isOpen, isReplaced, shownNames, onChange, onRemove, onToggleOptions }) {
  const problem = problemOf(row)
  const hasTypeProblem = problem !== "" && problem !== PROBLEM_REQUIRED
  return (
    <>
      <div className={cn(ROW_GRID, COLUMNS, !row.enabled && "opacity-50")}>
        <Checkbox
          label={TEXT.useRow}
          title={TEXT.useRowHint}
          checked={row.enabled}
          onChange={(event) => onChange({ enabled: event.target.checked })}
          className={cn(ROW_TOGGLE, isDraft && "invisible")}
        />
        <VariableInput
          value={row.key}
          title={row.key}
          placeholder={REQUEST_TABS_TEXT.variableLabel}
          aria-label={REQUEST_TABS_TEXT.variableLabel}
          spellCheck={false}
          onChange={(event) => onChange({ key: event.target.value })}
          className="font-mono"
        />
        <Select value={typeOf(row)} onChange={(event) => onChange({ type: event.target.value })} aria-label={TEXT.typeLabel}>
          {VARIABLE_TYPES.map((type) => <option key={type || "none"} value={type}>{typeName(type)}</option>)}
        </Select>
        <ValueCell row={row} onChange={onChange} />
        {isDraft ? <span /> : <FormMark row={row} shownNames={shownNames} />}
        <IconButton
          label={TEXT.fieldOptions}
          icon={SlidersHorizontal}
          aria-pressed={isOpen}
          onClick={onToggleOptions}
          className={cn(isDraft && "invisible", hasFieldSettings(row) && !isOpen && "text-primary")}
        />
        <IconButton label={KEY_VALUE_TEXT.removeRow} icon={X} onClick={onRemove} className={cn(isDraft && "invisible")} />
      </div>
      {hasTypeProblem && <p role="alert" className="ms-8 text-2xs text-destructive">{problemText(row, problem)}</p>}
      {isReplaced && <p className="ms-8 text-2xs text-muted-foreground">{TEXT.sessionReplaces}</p>}
      {isOpen && !isDraft && <FieldOptions row={row} shownNames={shownNames} onChange={onChange} />}
    </>
  )
}

function Table({ rows, onChange }) {
  const [openAt, setOpenAt] = useState(NONE_OPEN)
  const sessionVariables = useAppStore((state) => state.sessionVariables)
  const resolved = useAppStore(selectResolvedVariables)
  const shownNames = useMemo(() => hiddenNamesShown({ vars: serializeRows(rows) }, resolved), [rows, resolved])
  const shown = [...rows, draftRow()]
  const commit = (next) => onChange(next.filter((row) => !isEmptyRow(row)))
  const replaceRow = (index, patch) => commit(shown.map((row, at) => (at === index ? { ...row, ...patch } : row)))
  const removeRow = (index) => {
    setOpenAt(NONE_OPEN)
    commit(shown.filter((_, at) => at !== index))
  }

  return (
    <div className="min-w-[36rem]">
      <ColumnLabels />
      <div className={ROW_STACK}>
        {shown.map((row, index) => (
          <VariableRow
            key={index}
            row={row}
            isDraft={index === rows.length}
            isOpen={openAt === index}
            isReplaced={isSentRow(row) && Object.hasOwn(sessionVariables || {}, rowName(row))}
            shownNames={shownNames}
            onChange={(patch) => replaceRow(index, patch)}
            onRemove={() => removeRow(index)}
            onToggleOptions={() => setOpenAt(openAt === index ? NONE_OPEN : index)}
          />
        ))}
      </div>
    </div>
  )
}

const shownValue = ({ secret, value }) => (secret ? HIDDEN_VALUE : value)

function Source({ entry }) {
  if (hasScopeMark(entry.source)) return <ScopeMark source={entry.source} label={entry.owner || ""} />
  return <span className="truncate">{VARIABLE_TEXT.sources[entry.source]}</span>
}

function InheritedList() {
  const resolved = useAppStore(selectResolvedVariables)
  const inherited = useMemo(
    () => Array.from(resolved, ([name, details]) => ({ name, ...details })).filter(({ source }) => source !== REQUEST_SOURCE),
    [resolved]
  )

  return (
    <section aria-label={TEXT.inheritedTitle} className="mt-3 border-t border-border pt-2">
      <div className="mb-1 flex items-center gap-2">
        <SectionLabel>{TEXT.inheritedTitle}</SectionLabel>
        <InfoTip text={TEXT.inheritedHint} />
      </div>
      {inherited.length === 0 ? (
        <p className="text-xs text-muted-foreground">{TEXT.inheritedNone}</p>
      ) : (
        <ul className="flex min-w-[36rem] flex-col">
          {inherited.map((entry) => (
            <li key={entry.name} className="grid h-7 grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_8rem] items-center gap-x-2 text-xs">
              <span className="truncate font-mono text-foreground" title={entry.name}>{entry.name}</span>
              <span className="truncate font-mono text-muted-foreground" title={entry.secret ? TEXT.hiddenValue : entry.value}>{shownValue(entry)}</span>
              <span className="flex min-w-0 items-center gap-1 text-muted-foreground"><Source entry={entry} /></span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function VariablesPanel({ rows, onChange }) {
  const [isBulk, setIsBulk] = useState(false)
  const { showInheritedVariables } = usePreferences()

  return (
    <PanelBody>
      {isBulk ? (
        <BulkEditor rows={rows} keyLabel={REQUEST_TABS_TEXT.variableLabel} onChange={(next) => onChange(keepRowSettings(rows, next))} />
      ) : (
        <div className="overflow-x-auto">
          <Table rows={rows} onChange={onChange} />
        </div>
      )}
      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Checkbox checked={showInheritedVariables} onChange={(event) => updatePreferences({ showInheritedVariables: event.target.checked })}>
            {TEXT.showInherited}
          </Checkbox>
          <InfoTip text={TEXT.typeNote} />
        </div>
        <ModeSwitch rows={rows} showsBulk={isBulk} onSwitch={setIsBulk} />
      </div>
      {showInheritedVariables && <div className="overflow-x-auto"><InheritedList /></div>}
    </PanelBody>
  )
}
