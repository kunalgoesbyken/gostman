import { useState } from "react"
import { Button } from "../ui/button"
import { Checkbox } from "../ui/checkbox"
import { Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog"
import { toolWindow } from "../../lib/shell/dialogWindows"
import { MethodTag } from "../request/MethodTag"
import { formatDateTime } from "../../lib/i18n/format"
import { sourceLabel } from "../../lib/specs/openapiSpec"
import { defaultSelection, isEmptyPlan } from "../../lib/specs/specSync"
import { localizedText } from "../../lib/data/localized"
import { SPEC_TEXT } from "../../lib/specs/specText"

const SPEC_SYNC_WINDOW = toolWindow("spec-sync")

function Change({ id, label, method, detail, edited, checked, onToggle }) {
  return (
    <li className="flex min-h-7 items-center gap-2">
      <Checkbox label={label} checked={checked} onChange={() => onToggle(id)} />
      <MethodTag method={method} className="w-12" />
      <span className="min-w-0 flex-1 truncate text-xs" title={label}><bdi dir="auto">{detail}</bdi></span>
      {edited && <span className="shrink-0 text-2xs text-warning">{SPEC_TEXT.locallyEdited}</span>}
    </li>
  )
}

function Group({ title, count, children }) {
  if (count === 0) return null
  return (
    <section className="pb-4">
      <h3 className="pb-1 text-xs font-semibold text-foreground">{title} ({count})</h3>
      <ul>{children}</ul>
    </section>
  )
}

function BreakingChanges({ report }) {
  const breaking = report.changes.filter((change) => change.severity === "breaking")
  return (
    <section className="pb-4">
      <h3 className="pb-1 text-xs font-semibold text-foreground">{SPEC_TEXT.syncBreaking(report.breaking)}</h3>
      {report.truncated && <p role="alert" className="pb-1 text-xs text-warning">{SPEC_TEXT.diffTruncated}</p>}
      {breaking.length === 0 && !report.truncated && <p className="text-xs text-muted-foreground">{SPEC_TEXT.syncNoBreaking}</p>}
      <ul>
        {breaking.map((change, index) => (
          <li key={index} className="py-0.5 text-xs break-words">
            <bdi dir="ltr" className="font-mono text-2xs text-muted-foreground">{[change.method, change.path, change.where].filter(Boolean).join(" ")}: </bdi>
            <bdi dir="auto">{localizedText(change.localized, change.message)}</bdi>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Summary({ link, plan }) {
  return (
    <p className="pb-3 text-xs text-muted-foreground">
      <span dir="ltr">{sourceLabel(link.source)}</span> - {SPEC_TEXT.syncedAt(formatDateTime(link.syncedAt))}
      {plan.unchanged > 0 && ` - ${SPEC_TEXT.unchanged(plan.unchanged)}`}
    </p>
  )
}

export function SpecSyncDialog({ dialog, link, actions, onClose }) {
  const { plan, folderId } = dialog
  const [selected, setSelected] = useState(() => defaultSelection(plan))
  const hasEdits = [...plan.changed, ...plan.removed].some((item) => item.edited)

  const toggle = (key) => setSelected((current) => {
    const next = new Set(current)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    return next
  })

  return (
    <Dialog label={SPEC_TEXT.syncTitle} size="lg" floating={SPEC_SYNC_WINDOW} onClose={onClose}>
      <DialogHeader onClose={onClose}>
        <DialogTitle>{SPEC_TEXT.syncTitle}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <Summary link={link} plan={plan} />
        {isEmptyPlan(plan) && <p className="text-xs text-muted-foreground">{SPEC_TEXT.upToDate}</p>}
        {plan.changes && <BreakingChanges report={plan.changes} />}
        <Group title={SPEC_TEXT.added} count={plan.added.length}>
          {plan.added.map((operation) => (
            <Change
              key={operation.key}
              id={operation.key}
              label={operation.key}
              method={operation.method}
              detail={`${operation.path}${operation.summary ? ` - ${operation.summary}` : ""}`}
              checked={selected.has(operation.key)}
              onToggle={toggle}
            />
          ))}
        </Group>
        <Group title={SPEC_TEXT.changed} count={plan.changed.length}>
          {plan.changed.map((item) => (
            <Change
              key={item.key}
              id={item.key}
              label={item.key}
              method={item.method}
              detail={item.name}
              edited={item.edited}
              checked={selected.has(item.key)}
              onToggle={toggle}
            />
          ))}
        </Group>
        <Group title={SPEC_TEXT.removed} count={plan.removed.length}>
          {plan.removed.map((item) => (
            <Change
              key={item.key}
              id={item.key}
              label={item.key}
              method={item.method}
              detail={item.name}
              edited={item.edited}
              checked={selected.has(item.key)}
              onToggle={toggle}
            />
          ))}
        </Group>
        {hasEdits && <p className="text-xs text-muted-foreground">{SPEC_TEXT.keepEditsNote}</p>}
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={() => actions.openDiff(link.source)}>{SPEC_TEXT.diffWithOlder}</Button>
        <Button variant="outline" onClick={onClose}>{SPEC_TEXT.close}</Button>
        <Button disabled={selected.size === 0} onClick={() => actions.apply(folderId, plan, selected)}>{SPEC_TEXT.apply}</Button>
      </DialogFooter>
    </Dialog>
  )
}
