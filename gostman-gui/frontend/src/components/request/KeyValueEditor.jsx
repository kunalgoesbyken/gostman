import { memo, useCallback, useId, useRef, useState } from "react"
import { Lock, LockOpen, X } from "lucide-react"
import { shallow } from "zustand/shallow"
import { Button, IconButton } from "../ui/button"
import { Checkbox } from "../ui/checkbox"
import { VariableInput, VariableTextarea } from "../variables/VariableInput"
import { PanelBody, SectionLabel } from "../ui/panel"
import { InfoTip } from "../ui/infoTip"
import { Select } from "../ui/select"
import { FileField } from "./FileField"
import { EMPTY_ATTACHMENT } from "../../lib/request/attachments"
import { ROW_FILE, ROW_TEXT, isBlankFileRow, isBlankRow, isFileRow } from "../../lib/request/rows"
import { asksHeaderSecrecy, isMarkedNotSecret, NOT_SECRET } from "../../lib/request/headerSecrecy"
import { bulkTextToRows, fitsBulkText, rowsToBulkText } from "../../lib/request/bulkRows"
import { KEY_VALUE_TEXT as TEXT } from "../../lib/request/keyValueText"
import { cn } from "../../lib/utils"

export const PLAIN_COLUMNS = "grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1fr)_1.75rem]"
export const HEADER_COLUMNS = "grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1fr)_1.75rem_1.75rem]"
const TYPED_COLUMNS = "grid-cols-[1.5rem_minmax(0,1fr)_5rem_minmax(0,1.5fr)_1.75rem] max-sm:grid-cols-[1.5rem_5rem_minmax(0,1fr)_1.75rem] max-sm:gap-y-1"
const TYPED_KEY = "max-sm:col-span-2"
const TYPED_TYPE = "max-sm:order-1 max-sm:col-start-2"
const TYPED_VALUE = "max-sm:order-1"
const PLACED_COLUMNS = "grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,11rem)_1.75rem] max-sm:grid-cols-[1.5rem_minmax(0,1fr)_1.75rem] max-sm:gap-y-1"
const PLACED_BELOW = "max-sm:order-1 max-sm:col-start-2"

export const ROW_GRID = "grid items-center gap-x-2"
export const ROW_STACK = "flex flex-col gap-1"
export const ROW_TOGGLE = "justify-start"

const MIN_BULK_LINES = 6

const draftRow = (typed, fileRows, placements) => (
  fileRows ? asFileRow({ key: "", enabled: true }) : { key: "", value: "", enabled: true, ...(typed && { type: ROW_TEXT }), ...(placements && { in: placements.fallback }) }
)

const asTextRow = ({ key, enabled }) => ({ key, value: "", enabled, type: ROW_TEXT })
const asFileRow = ({ key, enabled }) => ({ key, value: "", enabled, type: ROW_FILE, ...EMPTY_ATTACHMENT })

function ColumnLabels({ columns, typed, secrecy, placements, keyLabel, valueLabel }) {
  return (
    <div className={cn(ROW_GRID, "h-6", columns)}>
      <span />
      <SectionLabel className={cn(typed && TYPED_KEY)}>{keyLabel}</SectionLabel>
      {typed && <SectionLabel className="max-sm:hidden">{TEXT.type}</SectionLabel>}
      <SectionLabel className={cn((typed || placements) && "max-sm:hidden")}>{valueLabel}</SectionLabel>
      {placements && <SectionLabel className="max-sm:hidden">{placements.label}</SectionLabel>}
      {secrecy && <span />}
      <span />
    </div>
  )
}

function SecrecyToggle({ row, isDraft, onChange }) {
  if (isDraft || !asksHeaderSecrecy(row.key)) return <span />
  const isNotSecret = isMarkedNotSecret(row)
  return (
    <IconButton
      label={isNotSecret ? TEXT.headerNotSecret : TEXT.headerSecret}
      icon={isNotSecret ? LockOpen : Lock}
      aria-pressed={isNotSecret}
      onClick={() => onChange({ secret: isNotSecret ? undefined : NOT_SECRET })}
      className={isNotSecret ? undefined : "text-primary"}
    />
  )
}

function ValueCell({ row, label, suggest, onChange }) {
  if (isFileRow(row)) {
    return <FileField fileName={row.fileName} data={row.data} path={row.path} empty={row.empty} onChange={onChange} />
  }
  return (
    <VariableInput
      value={row.value}
      title={row.value}
      suggest={suggest}
      placeholder={label}
      aria-label={label}
      spellCheck={false}
      onChange={(event) => onChange({ value: event.target.value })}
      className="font-mono"
    />
  )
}

const sameRowProps = ({ row: before, ...beforeRest }, { row: after, ...afterRest }) => shallow(before, after) && shallow(beforeRest, afterRest)

const Row = memo(function Row({ row, index, columns, typed, secrecy, placements, isDraft, keyLabel, valueLabel, suggestions, onChange, onReplace, onRemove }) {
  const change = (patch) => onChange(index, patch)
  const valueLine = typed ? TYPED_VALUE : placements && PLACED_BELOW
  const keyInput = (
    <VariableInput
      value={row.key}
      title={row.key}
      suggest={suggestions?.names}
      placeholder={keyLabel}
      aria-label={keyLabel}
      spellCheck={false}
      onChange={(event) => change({ key: event.target.value })}
      className="font-mono"
    />
  )
  const valueCell = <ValueCell row={row} label={valueLabel} suggest={suggestions && ((text) => suggestions.values(row.key, text))} onChange={change} />
  return (
    <div role="group" aria-label={isDraft ? TEXT.newRow : TEXT.row(index + 1)} className={cn(ROW_GRID, columns, !row.enabled && "opacity-50")}>
      <Checkbox
        label={TEXT.sendRow}
        checked={row.enabled}
        onChange={(event) => change({ enabled: event.target.checked })}
        className={cn(ROW_TOGGLE, isDraft && "invisible")}
      />
      {typed ? <div className={cn("min-w-0", TYPED_KEY)}>{keyInput}</div> : keyInput}
      {typed && (
        <div className={cn("min-w-0", TYPED_TYPE)}>
          <Select
            value={row.type || ROW_TEXT}
            onChange={(event) => onReplace(index, event.target.value === ROW_FILE ? asFileRow(row) : asTextRow(row))}
            aria-label={TEXT.fieldType}
          >
            <option value={ROW_TEXT}>{TEXT.text}</option>
            <option value={ROW_FILE}>{TEXT.file}</option>
          </Select>
        </div>
      )}
      {valueLine ? <div className={cn("min-w-0", valueLine)}>{valueCell}</div> : valueCell}
      {placements && (
        <div className={cn("min-w-0", PLACED_BELOW)}>
          <Select value={row.in || placements.fallback} onChange={(event) => change({ in: event.target.value })} aria-label={placements.label}>
            {placements.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </Select>
        </div>
      )}
      {secrecy && <SecrecyToggle row={row} isDraft={isDraft} onChange={change} />}
      <IconButton label={TEXT.removeRow} icon={X} onClick={() => onRemove(index)} className={cn(isDraft && "invisible")} />
    </div>
  )
}, sameRowProps)

export function BulkEditor({ rows, keyLabel, onChange }) {
  const hintId = useId()
  const [draft, setDraft] = useState(() => rowsToBulkText(rows))
  const current = rowsToBulkText(rows)
  const text = rowsToBulkText(bulkTextToRows(draft)) === current ? draft : current

  const edit = (event) => {
    setDraft(event.target.value)
    onChange(bulkTextToRows(event.target.value))
  }

  return (
    <div className="flex flex-col gap-2">
      <VariableTextarea
        autoFocus
        value={text}
        onChange={edit}
        rows={Math.max(MIN_BULK_LINES, rows.length + 1)}
        aria-label={TEXT.bulkLabel(keyLabel)}
        aria-describedby={hintId}
        placeholder={TEXT.bulkPlaceholder(keyLabel)}
        spellCheck={false}
      />
      <p id={hintId} className="text-2xs text-muted-foreground">{TEXT.bulkHint}</p>
    </div>
  )
}

export function TableEditor({ rows, typed, secrecy, fileRows, placements, keyLabel, valueLabel, suggestions, onChange }) {
  const columns = placements ? PLACED_COLUMNS : typed ? TYPED_COLUMNS : secrecy ? HEADER_COLUMNS : PLAIN_COLUMNS
  const shown = [...rows, draftRow(typed, fileRows, placements)]
  const latest = useRef(null)
  latest.current = { shown, fileRows, onChange }

  const commit = useCallback((next) => {
    const { fileRows: isFile, onChange: report } = latest.current
    report(next.filter((row) => !(isFile ? isBlankFileRow(row) : isBlankRow(row))))
  }, [])
  const replaceRow = useCallback((index, replacement) => commit(latest.current.shown.map((row, at) => (at === index ? replacement : row))), [commit])
  const editRow = useCallback((index, patch) => replaceRow(index, { ...latest.current.shown[index], ...patch }), [replaceRow])
  const removeRow = useCallback((index) => commit(latest.current.shown.filter((_, at) => at !== index)), [commit])

  return (
    <>
      <ColumnLabels columns={columns} typed={typed} secrecy={secrecy} placements={placements} keyLabel={keyLabel} valueLabel={valueLabel} />
      <div className={cn(ROW_STACK, (typed || placements) && "max-sm:gap-4")}>
        {shown.map((row, index) => (
          <Row
            key={index}
            row={row}
            index={index}
            columns={columns}
            typed={typed}
            secrecy={secrecy}
            placements={placements}
            isDraft={index === rows.length}
            keyLabel={keyLabel}
            valueLabel={valueLabel}
            suggestions={suggestions}
            onChange={editRow}
            onReplace={replaceRow}
            onRemove={removeRow}
          />
        ))}
      </div>
    </>
  )
}

export function ModeSwitch({ rows, showsBulk, onSwitch }) {
  if (showsBulk) {
    return (
      <Button variant="ghost" size="sm" onClick={() => onSwitch(false)}>
        {TEXT.editAsTable}
      </Button>
    )
  }
  if (!fitsBulkText(rows)) return <p className="text-2xs text-muted-foreground">{TEXT.bulkUnavailable}</p>
  return (
    <Button variant="ghost" size="sm" onClick={() => onSwitch(true)}>
      {TEXT.bulkEdit}
    </Button>
  )
}

export function KeyValueEditor({ rows, onChange, keyLabel = TEXT.key, valueLabel = TEXT.value, typed = false, secrecy = false, fileRows = false, suggestions, note, hint, children }) {
  const [isBulk, setIsBulk] = useState(false)
  const hasModeSwitch = !typed && !fileRows
  const showsBulk = isBulk && hasModeSwitch

  return (
    <PanelBody>
      {showsBulk ? (
        <BulkEditor rows={rows} keyLabel={keyLabel} onChange={onChange} />
      ) : (
        <TableEditor rows={rows} typed={typed} secrecy={secrecy} fileRows={fileRows} keyLabel={keyLabel} valueLabel={valueLabel} suggestions={suggestions} onChange={onChange} />
      )}
      {hint && !showsBulk && <p className="mt-3 text-2xs text-muted-foreground">{hint}</p>}
      {(hasModeSwitch || note) && (
        <div className="mt-2 flex items-center justify-between gap-2">
          {note ? <InfoTip text={note} /> : <span />}
          {hasModeSwitch && <ModeSwitch rows={rows} showsBulk={showsBulk} onSwitch={setIsBulk} />}
        </div>
      )}
      {children}
    </PanelBody>
  )
}
