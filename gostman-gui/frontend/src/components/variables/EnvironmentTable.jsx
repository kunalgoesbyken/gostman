import { Suspense, useEffect, useMemo, useRef, useState } from "react"
import { Eye, EyeOff, KeyRound, Lock, LockOpen, Maximize2, SlidersHorizontal, X } from "lucide-react"
import { Button, IconButton } from "../ui/button"
import { Checkbox } from "../ui/checkbox"
import { InfoTip } from "../ui/infoTip"
import { Field } from "../ui/field"
import { Input } from "../ui/input"
import { Select } from "../ui/select"
import { Textarea } from "../ui/textarea"
import { DialogPending } from "../ui/dialog"
import { Notice, SectionLabel } from "../ui/panel"
import { BLANK_REFERENCE, ReferenceFields } from "../auth/SecretReferenceFields"
import { useSecretConnections } from "../../hooks/useSecretConnections"
import { looksLikeCredential } from "../../lib/secrets/credentialLook"
import { ENVIRONMENT_TEXT as TEXT } from "../../lib/variables/environmentText"
import { REQUEST_VARIABLES_TEXT } from "../../lib/variables/requestVariablesText"
import { PROBLEM_REQUIRED, TYPE_BOOLEAN, TYPE_ENUM, VARIABLE_TYPES, typeOf } from "../../lib/variables/requestVariables"
import { VARIABLES_PANEL_TEXT } from "../../lib/variables/variablesPanelText"
import { detailsOf } from "../../lib/variables/variableDetails"
import { entryProblem } from "../../lib/variables/variableEntryChecks"
import { REFERENCE_TEXT } from "../../lib/secrets/secretsText"
import { asText } from "../../lib/variables/variableScopes"
import { cn } from "../../lib/utils"
import { isImeEvent } from "../../lib/shell/imeEvent"
import { lazyDialog } from "../../lib/shell/lazyNamed"

const VariableValueDialog = lazyDialog(() => import("./VariableValueDialog"), "VariableValueDialog")

const NARROW_SPACING = "max-sm:gap-x-1 max-sm:px-3"
const COLUMNS = `grid grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1.5fr)_1.5rem_1.5rem_1.5rem] items-center gap-x-2 px-4 ${NARROW_SPACING} max-sm:grid-cols-[1.5rem_minmax(0,1fr)_repeat(3,1.5rem)]`
const REFERENCE_COLUMNS = `grid grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1.5fr)_1.5rem_1.5rem_1.5rem_1.5rem] items-center gap-x-2 px-4 ${NARROW_SPACING} max-sm:grid-cols-[1.5rem_minmax(0,1fr)_repeat(4,1.5rem)]`
const DETAIL_COLUMNS = `grid grid-cols-[1.5rem_minmax(0,1fr)_7.5rem_minmax(0,1.5fr)_1.5rem_1.5rem_1.5rem_1.5rem] items-center gap-x-2 px-4 ${NARROW_SPACING} max-sm:grid-cols-[1.5rem_minmax(0,1fr)_repeat(4,1.5rem)]`
const DETAIL_REFERENCE_COLUMNS = `grid grid-cols-[1.5rem_minmax(0,1fr)_7.5rem_minmax(0,1.5fr)_1.5rem_1.5rem_1.5rem_1.5rem_1.5rem] items-center gap-x-2 px-4 ${NARROW_SPACING} max-sm:grid-cols-[1.5rem_minmax(0,1fr)_repeat(5,1.5rem)]`
const BELOW_NAME = "max-sm:order-1 max-sm:[grid-column:2/-1]"
const NONE_OPEN = -1
const NO_NAMES = []

const columnsOf = (references, features) => {
  if (features.details) return references ? DETAIL_REFERENCE_COLUMNS : DETAIL_COLUMNS
  return references ? REFERENCE_COLUMNS : COLUMNS
}

const hasDetails = (row) => Boolean(row.description || row.choices || row.required)

const typeName = (type) => REQUEST_VARIABLES_TEXT.types[type || "none"]
const NEWLINE = "\n"
const MULTILINE_ROWS = 6
const BLANK_ROW = { name: "", value: "", secret: false, enabled: true }

const matches = (row, needle) => (
  row.name.toLowerCase().includes(needle) || (!row.secret && asText(row.value).toLowerCase().includes(needle))
)

const namedIndex = (rows, name) => (name ? rows.findIndex((row) => row.name === name) : -1)

const draftFor = (rows, name) => (name && namedIndex(rows, name) < 0 ? { ...BLANK_ROW, name } : BLANK_ROW)

function focusFor(rows, name, needle) {
  if (!name) return null
  const index = namedIndex(rows, name)
  return { index: index < 0 ? rows.length : index, field: "value", needle }
}

const lacksValue = (row, missing) => row.secret && !row.ref && asText(row.value) === "" && missing.includes(row.name)

const isUnnamed = (row) => row.name.trim() === "" && (asText(row.value) !== "" || Boolean(row.ref))

function ReadOnlyText({ text, label, className }) {
  return (
    <span aria-label={label} title={text} className={cn("flex h-7 min-w-0 items-center font-mono text-xs text-foreground", className)}>
      <span dir="ltr" className="truncate">{text}</span>
    </span>
  )
}

function NameField({ row, isDraft, features, autoFocus, inputRef, onChange }) {
  if (features.readOnly) return <ReadOnlyText text={row.name} label={TEXT.variable} />
  const isMissing = !isDraft && isUnnamed(row)
  return (
    <Input
      ref={inputRef}
      value={row.name}
      autoFocus={autoFocus}
      placeholder={isMissing ? TEXT.nameRequired : TEXT.variable}
      aria-label={TEXT.variable}
      dir="ltr"
      aria-invalid={isMissing}
      spellCheck={false}
      onChange={(event) => onChange({ name: event.target.value })}
      className={cn("font-mono", isMissing && "border-warning placeholder:text-warning")}
    />
  )
}

const lineCount = (row) => asText(row.value).split(NEWLINE).length

const showsLines = (row, isRevealed) => lineCount(row) > 1 && (!row.secret || isRevealed)

function MultilineValue({ text, autoFocus, onBlur, onChange }) {
  const field = useRef(null)
  useEffect(() => {
    if (!autoFocus) return
    const { value } = field.current
    field.current.focus()
    field.current.setSelectionRange(value.length, value.length)
  }, [autoFocus])
  return (
    <Textarea
      ref={field}
      rows={Math.min(text.split(NEWLINE).length, MULTILINE_ROWS)}
      value={text}
      placeholder={TEXT.value}
      aria-label={TEXT.value}
      dir="ltr"
      onChange={(event) => onChange({ value: event.target.value })}
      onBlur={onBlur}
    />
  )
}

function ValueInput({ row, isRevealed, readOnly, autoFocus, onBlur, onChange }) {
  const [addedLine, setAddedLine] = useState(false)
  const [isGrown, setIsGrown] = useState(false)
  const isHidden = row.secret && !isRevealed
  const text = asText(row.value)
  const hasLines = text.includes(NEWLINE)
  if (hasLines && !isGrown) setIsGrown(true)
  if (readOnly || (isHidden && hasLines)) return <ReadOnlyText text={isHidden ? TEXT.hiddenValue : text} label={TEXT.value} />
  if (!isHidden && (hasLines || isGrown)) return <MultilineValue text={text} autoFocus={addedLine} onBlur={onBlur} onChange={onChange} />
  const addLine = (event) => {
    if (event.key !== "Enter" || !event.shiftKey || isImeEvent(event) || isHidden || row.name.trim() === "") return
    event.preventDefault()
    setAddedLine(true)
    setIsGrown(true)
    onChange({ value: text + NEWLINE })
  }
  return (
    <Input
      type={isHidden ? "password" : "text"}
      value={text}
      autoFocus={autoFocus}
      placeholder={row.noValue ? TEXT.noValueHere : TEXT.value}
      title={row.noValue ? TEXT.noValueTitle : TEXT.valueLines}
      aria-label={TEXT.value}
      dir="ltr"
      autoComplete="off"
      spellCheck={false}
      onChange={(event) => onChange({ value: event.target.value })}
      onKeyDown={addLine}
      onBlur={onBlur}
      className={cn("font-mono", row.noValue && "border-warning placeholder:text-warning")}
    />
  )
}

function ValueField({ onOpenEditor, ...props }) {
  const { row, isRevealed, readOnly } = props
  const canOpenEditor = Boolean(onOpenEditor) && !readOnly && (!row.secret || isRevealed)
  return (
    <div className={cn("relative min-w-0", BELOW_NAME, canOpenEditor && "[&_input]:pe-8 [&_textarea]:pe-8")}>
      <ValueInput {...props} />
      {canOpenEditor && (
        <IconButton label={TEXT.openEditor} icon={Maximize2} size="icon-xs" onClick={onOpenEditor} className="absolute end-1 top-0.5" />
      )}
    </div>
  )
}

function ReferenceSummary({ reference }) {
  const target = reference.path ? `${reference.provider}: ${reference.path}` : REFERENCE_TEXT.manager
  return (
    <span title={target} className={cn("flex h-7 min-w-0 items-center gap-1.5 rounded-md border border-dashed border-border px-2 text-xs text-muted-foreground", BELOW_NAME)}>
      <KeyRound className="h-3.5 w-3.5 shrink-0" />
      <span dir="ltr" className="truncate font-mono">{target}</span>
    </span>
  )
}

function TypeSelect({ row, onChange }) {
  return (
    <Select value={typeOf(row)} onChange={(event) => onChange({ type: event.target.value })} aria-label={TEXT.type}>
      {VARIABLE_TYPES.map((type) => <option key={type || "none"} value={type}>{typeName(type)}</option>)}
    </Select>
  )
}

function SecretToggleCell({ row, isDraft, features, onChange }) {
  if (!features.secret || isDraft || row.ref) return <span />
  return (
    <IconButton
      label={row.secret ? TEXT.notSecret : TEXT.secret}
      icon={row.secret ? Lock : LockOpen}
      size="icon-xs"
      aria-pressed={row.secret}
      onClick={() => onChange({ secret: !row.secret })}
      className={row.secret ? "text-primary" : undefined}
    />
  )
}

function ReferenceToggleCell({ row, isDraft, references, onChange }) {
  if (isDraft) return <span />
  const toggleReference = () => onChange(row.ref ? { ref: undefined } : { ref: { ...BLANK_REFERENCE, provider: references.connections[0]?.alias ?? "" }, value: "", secret: false })
  return (
    <IconButton
      label={row.ref ? REFERENCE_TEXT.usePlain : REFERENCE_TEXT.useManager}
      icon={KeyRound}
      size="icon-xs"
      aria-pressed={Boolean(row.ref)}
      onClick={toggleReference}
      className={row.ref ? "text-primary" : undefined}
    />
  )
}

function OptionsCell({ row, isDraft, isOpen, onToggleOptions }) {
  if (isDraft || row.ref) return <span />
  return (
    <IconButton
      label={VARIABLES_PANEL_TEXT.fieldOptions}
      icon={SlidersHorizontal}
      size="icon-xs"
      aria-pressed={isOpen}
      onClick={onToggleOptions}
      className={hasDetails(row) && !isOpen ? "text-primary" : undefined}
    />
  )
}

function RowCells({ row, isDraft, isRevealed, isOpen, focusField, features, references, onChange, onRemove, onToggleReveal, onToggleOptions, onOpenEditor }) {
  const canReveal = row.secret
  const rowRef = useRef(null)
  const isTall = !row.ref && showsLines(row, isRevealed)
  const nameRef = useRef(null)
  const askForName = (event) => {
    if (!isDraft && isUnnamed(row) && rowRef.current?.contains(event.relatedTarget)) nameRef.current?.focus()
  }
  return (
    <div ref={rowRef} className={cn(columnsOf(references, features), "max-sm:gap-y-1", isTall ? "items-start py-1" : "h-9 max-sm:h-auto max-sm:py-1")}>
      {features.enabled ? (
        <Checkbox
          label={TEXT.enabled}
          checked={row.enabled}
          onChange={(event) => onChange({ enabled: event.target.checked })}
          className={cn(isDraft && "invisible")}
        />
      ) : <span />}
      <NameField row={row} isDraft={isDraft} features={features} autoFocus={focusField === "name"} inputRef={nameRef} onChange={onChange} />
      {features.details && (isDraft || row.ref ? <span className="max-sm:hidden" /> : (
        <div className="min-w-0 max-sm:hidden">
          <TypeSelect row={row} onChange={onChange} />
        </div>
      ))}
      {row.ref ? <ReferenceSummary reference={row.ref} /> : <ValueField row={row} isRevealed={isRevealed} readOnly={features.readOnly} autoFocus={focusField === "value"} onBlur={askForName} onChange={onChange} onOpenEditor={onOpenEditor} />}
      {canReveal ? (
        <IconButton
          label={isRevealed ? TEXT.hide : TEXT.reveal}
          icon={isRevealed ? EyeOff : Eye}
          size="icon-xs"
          onClick={onToggleReveal}
        />
      ) : <span />}
      <SecretToggleCell row={row} isDraft={isDraft} features={features} onChange={onChange} />
      {references && <ReferenceToggleCell row={row} isDraft={isDraft} references={references} onChange={onChange} />}
      {features.details && <OptionsCell row={row} isDraft={isDraft} isOpen={isOpen} onToggleOptions={onToggleOptions} />}
      {!features.readOnly && !isDraft ? <IconButton label={TEXT.removeRow} icon={X} size="icon-xs" onClick={onRemove} /> : <span />}
    </div>
  )
}

const isUnmarkedCredential = (row, isDraft, features) => (
  features.secret && !features.readOnly && !isDraft && row.enabled && !row.secret && !row.ref && looksLikeCredential(row.name, row.value)
)

function CredentialHint({ onMarkSecret }) {
  return (
    <div role="status" className="flex items-center gap-2 px-4 pb-2 text-xs text-warning">
      <span className="min-w-0 flex-1">{TEXT.looksLikeCredential}</span>
      <Button variant="outline" size="sm" onClick={onMarkSecret}>{TEXT.secret}</Button>
    </div>
  )
}

function RowDetails({ row, onChange }) {
  return (
    <div className="ms-8 mb-2 mt-1 flex max-w-xl flex-col gap-2 border-s border-border ps-3">
      <Field label={TEXT.type} className="sm:hidden">
        <TypeSelect row={row} onChange={onChange} />
      </Field>
      <Field label={TEXT.description}>
        <Input value={row.description ?? ""} placeholder={TEXT.descriptionPlaceholder} onChange={(event) => onChange({ description: event.target.value })} />
      </Field>
      {typeOf(row) === TYPE_ENUM && (
        <Field label={TEXT.choices}>
          <Input value={row.choices ?? ""} placeholder={TEXT.choicesPlaceholder} onChange={(event) => onChange({ choices: event.target.value })} className="font-mono" />
        </Field>
      )}
      {typeOf(row) !== TYPE_BOOLEAN && (
        <span className="flex items-center gap-1">
          <Checkbox checked={row.required === true} onChange={(event) => onChange({ required: event.target.checked })}>{TEXT.required}</Checkbox>
          <InfoTip text={TEXT.requiredHint} />
        </span>
      )}
    </div>
  )
}

function RowNotes({ row, isOpen }) {
  const problem = row.enabled ? entryProblem(row) : null
  return (
    <>
      {row.description && !isOpen && <p className="ms-8 px-4 pb-1 text-2xs text-muted-foreground">{row.description}</p>}
      {problem && (
        <p role={problem.problem === PROBLEM_REQUIRED ? "status" : "alert"} className={cn("ms-8 px-4 pb-1 text-2xs", problem.problem === PROBLEM_REQUIRED ? "text-warning" : "text-destructive")}>
          {problem.message}
        </p>
      )}
    </>
  )
}

function Row(props) {
  const { row, isDraft, isOpen, features, references, onChange } = props
  return (
    <div className={cn("border-b border-border", !row.enabled && "opacity-50")}>
      <RowCells {...props} />
      {features.details && !isDraft && !row.ref && <RowNotes row={row} isOpen={isOpen} />}
      {features.details && !isDraft && !row.ref && isOpen && <RowDetails row={row} onChange={onChange} />}
      {isUnmarkedCredential(row, isDraft, features) && <CredentialHint onMarkSecret={() => onChange({ secret: true })} />}
      {row.ref && references && <ReferenceFields reference={row.ref} {...references} onChange={(ref) => onChange({ ref })} />}
    </div>
  )
}

const INHERITED_COLUMNS = `grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,8rem)_auto] items-center gap-x-2 px-4 ${NARROW_SPACING} max-sm:grid-cols-[minmax(0,1fr)_auto]`
const INHERITED_LINE = "max-sm:col-start-1"

function InheritedRows({ entries, onOverride }) {
  return (
    <section aria-label={TEXT.inheritedRows} className="mt-2">
      <div className="flex h-7 items-center gap-1 border-b border-border px-4">
        <SectionLabel>{TEXT.inheritedRows}</SectionLabel>
        <InfoTip text={TEXT.inheritedNote} />
      </div>
      {entries.map((entry) => (
        <div key={entry.name} className={cn(INHERITED_COLUMNS, "h-9 border-b border-border max-sm:h-auto max-sm:py-1")}>
          <ReadOnlyText text={entry.name} label={TEXT.variable} />
          <ReadOnlyText text={entry.secret || entry.ref ? TEXT.hiddenValue : asText(entry.value)} label={TEXT.value} className={INHERITED_LINE} />
          <span title={TEXT.inheritedFrom(entry.from)} className={cn("truncate text-xs text-muted-foreground", INHERITED_LINE)}>{TEXT.inheritedFrom(entry.from)}</span>
          <Button variant="outline" size="sm" aria-label={TEXT.overrideVariable(entry.name)} onClick={() => onOverride(entry)} className="max-sm:col-start-2 max-sm:row-span-3 max-sm:row-start-1">{TEXT.override}</Button>
        </div>
      ))}
    </section>
  )
}

export const READ_ONLY_FEATURES = { enabled: false, secret: false, readOnly: true }

export function EnvironmentTable({ rows, query, features, secrets, draftName = "", note, inherited = [], missing = NO_NAMES, onChange }) {
  const { connections, kinds, isLoaded } = useSecretConnections(secrets)
  const references = secrets && features.references ? { secrets, connections, kinds, isLoaded } : null
  const [revealed, setRevealed] = useState(() => new Set())
  const [draft, setDraft] = useState(() => draftFor(rows, draftName))
  const [editing, setEditing] = useState(null)
  const [openAt, setOpenAt] = useState(NONE_OPEN)
  const needle = query.trim().toLowerCase()
  const [focus, setFocus] = useState(() => focusFor(rows, draftName, needle))
  const visible = useMemo(
    () => rows.map((row, index) => ({ row: lacksValue(row, missing) ? { ...row, noValue: true } : row, index })).filter(({ row }) => !needle || matches(row, needle)),
    [rows, needle, missing]
  )

  const consumeFocus = () => {
    if (focus) setFocus(null)
  }

  const focusFieldAt = (index) => (focus?.index === index && focus.needle === needle ? focus.field : null)

  const addRow = (patch) => {
    setFocus({ index: rows.length, field: Object.keys(patch)[0], needle })
    setDraft(BLANK_ROW)
    onChange([...rows, { ...draft, ...patch }])
  }

  const shownInherited = useMemo(
    () => inherited.filter((entry) => !needle || matches(entry, needle)),
    [inherited, needle]
  )

  const override = (entry) => {
    const { name, value, secret, ref } = entry
    setFocus({ index: rows.length, field: "value", needle })
    onChange([...rows, { name, value, secret, enabled: true, ...(ref && { ref }), ...detailsOf(entry) }])
  }

  const edit = (index, patch) => onChange(rows.map((row, at) => (at === index ? { ...row, ...patch } : row)))
  const forgetReveal = (index) => setRevealed((current) => new Set([...current].filter((at) => at !== index).map((at) => (at > index ? at - 1 : at))))
  const toggleReveal = (index) => setRevealed((current) => {
    const next = new Set(current)
    if (!next.delete(index)) next.add(index)
    return next
  })

  return (
    <div onFocus={consumeFocus} className="min-h-0 flex-1 overflow-y-auto">
      {!features.readOnly && rows.some(isUnnamed) && <Notice tone="warning" role="status">{TEXT.unnamedRows}</Notice>}
      <div className={cn(columnsOf(references, features), "h-7 border-b border-border")}>
        <span />
        <span className="flex min-w-0 items-center gap-1">
          <SectionLabel>{TEXT.variable}</SectionLabel>
          {note && <InfoTip text={note} />}
        </span>
        {features.details && (
          <span className="flex min-w-0 items-center gap-1 max-sm:hidden">
            <SectionLabel>{TEXT.type}</SectionLabel>
            <InfoTip text={REQUEST_VARIABLES_TEXT.typeHint} />
          </span>
        )}
        <SectionLabel className="max-sm:hidden">{TEXT.value}</SectionLabel>
        <span />
        <span />
        <span />
        {references && <span />}
        {features.details && <span />}
      </div>
      {visible.map(({ row, index }) => (
        <Row
          key={index}
          row={row}
          isRevealed={revealed.has(index)}
          isOpen={openAt === index}
          focusField={focusFieldAt(index)}
          features={features}
          references={references}
          onChange={(patch) => edit(index, patch)}
          onRemove={() => {
            setOpenAt(NONE_OPEN)
            forgetReveal(index)
            onChange(rows.filter((_, at) => at !== index))
          }}
          onToggleReveal={() => toggleReveal(index)}
          onToggleOptions={() => setOpenAt(openAt === index ? NONE_OPEN : index)}
          onOpenEditor={() => setEditing(index)}
        />
      ))}
      {!features.readOnly && (
        <Row
          isDraft
          row={draft}
          focusField={focusFieldAt(rows.length)}
          features={features}
          references={references}
          onChange={addRow}
        />
      )}
      {shownInherited.length > 0 && <InheritedRows entries={shownInherited} onOverride={override} />}
      {rows[editing] && (
        <Suspense fallback={<DialogPending />}>
          <VariableValueDialog
            name={rows[editing].name}
            value={asText(rows[editing].value)}
            onChange={(value) => edit(editing, { value })}
            onClose={() => setEditing(null)}
          />
        </Suspense>
      )}
    </div>
  )
}
