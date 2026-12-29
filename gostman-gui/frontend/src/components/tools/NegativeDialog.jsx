import { useMemo, useState } from "react"
import { Badge } from "../ui/badge"
import { Button } from "../ui/button"
import { Checkbox } from "../ui/checkbox"
import { MODELESS_WINDOWS } from "../../lib/shell/dialogWindows"
import { Dialog } from "../ui/dialog"
import { ToolDialogHeader } from "./ToolDialogHeader"
import { FeatureEmpty } from "../features/FeatureEmpty"
import { LabeledNumberField } from "../ui/numberField"
import { MethodTag } from "../request/MethodTag"
import { Toolbar } from "../ui/panel"
import { Select } from "../ui/select"
import { ROOT_ID, buildCollectionTree, listFolders } from "../../lib/tree/collectionTree"
import { DEFAULT_LIMIT, DEFAULT_RATE, hostsOfPlan, planNegative, variantCount } from "../../lib/run/negativeRun"
import { NEGATIVE_TEXT as TEXT } from "../../lib/run/negativeText"
import { DONE, RUNNING, useNegativeStore } from "../../lib/run/negativeSession"
import { isEqual } from "../../lib/dataUtils"
import { useAppStore } from "../../store/appStore"
import { useStateFor } from "../../hooks/useStateFor"
import { HOVER_FILL } from "../ui/interactive"

const NEGATIVE_WINDOW = MODELESS_WINDOWS.negative
const PATH_SEPARATOR = " / "
const SEVERITY_VARIANTS = { high: "destructive", medium: "warning", low: "secondary" }

function SeverityBadge({ severity }) {
  return <Badge variant={SEVERITY_VARIANTS[severity]} className="w-16 shrink-0 justify-center">{TEXT.severity[severity]}</Badge>
}

function VariantList({ plan }) {
  return (
    <details className="border-b border-border">
      <summary className={`flex min-h-9 cursor-pointer items-center px-4 text-xs font-medium text-foreground ${HOVER_FILL}`}>{TEXT.variantsTitle}</summary>
      <ul className="pb-2">
        {plan.map(({ request, variants }) => (
          <li key={request.id} className="px-4 py-1 text-xs">
            <div className="flex items-center gap-2">
              <MethodTag method={request.method} className="w-12" />
              <span className="min-w-0 truncate text-foreground">{request.name}</span>
            </div>
            <ul className="ps-14 text-muted-foreground">
              {variants.map((variant) => (
                <li key={variant.id} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate">{variant.label}</span>
                  <SeverityBadge severity={variant.severity} />
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </details>
  )
}

function Findings({ findings }) {
  const groups = Object.values(Object.groupBy(findings, (found) => found.requestId))
  return (
    <ul>
      {groups.map((group) => (
        <li key={group[0].requestId} className="border-b border-border px-4 py-2">
          <div className="flex items-center gap-2 text-xs">
            <MethodTag method={group[0].method} className="w-12" />
            <span className="min-w-0 truncate font-medium text-foreground">{group[0].requestName}</span>
          </div>
          <ul className="ps-14 pt-1">
            {group.map((found, index) => (
              <li key={index} className="flex items-start gap-2 py-0.5 text-xs text-muted-foreground">
                <SeverityBadge severity={found.severity} />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{found.message}</span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}

export function NegativeDialog({ folders, actions }) {
  const requests = useAppStore((s) => s.requests)
  const { folderId, isConfirmed, phase, sent, findings } = useNegativeStore()
  const [rate, setRate] = useState(DEFAULT_RATE)
  const [limit, setLimit] = useState(DEFAULT_LIMIT)

  const scopes = useMemo(() => listFolders(buildCollectionTree(folders, [])), [folders])
  const [rechecked, setRechecked] = useStateFor([requests, folders, folderId], null)
  const planned = useMemo(() => planNegative({ ...useAppStore.getState(), requests, folders }, folderId), [requests, folders, folderId])
  const plan = rechecked ?? planned
  const hosts = useMemo(() => hostsOfPlan(useAppStore.getState(), plan), [plan])
  const total = Math.min(variantCount(plan), limit)
  const isRunning = phase === RUNNING
  const isDone = phase === DONE
  const canStart = total > 0 && isConfirmed && hosts.length > 0 && !isRunning

  const start = () => {
    const state = useAppStore.getState()
    const current = planNegative({ ...state, folders }, folderId)
    if (!isEqual(hostsOfPlan(state, current), hosts)) {
      actions.setConfirmed(false)
      setRechecked(current)
      return
    }
    actions.start(current, { rate, limit }, Math.min(variantCount(current), limit))
  }

  return (
    <Dialog label={TEXT.title} size="lg" floating={NEGATIVE_WINDOW} onClose={actions.close}>
      <ToolDialogHeader featureId="negative-tests" onClose={actions.close}>
      </ToolDialogHeader>
      <p className="shrink-0 border-b border-border px-4 py-2 text-xs text-muted-foreground">{TEXT.intro}</p>
      <Toolbar className="h-auto flex-wrap py-1.5">
        <div className="w-48 shrink-0">
          <Select value={folderId} disabled={isRunning} onChange={(event) => actions.setScope(event.target.value)} aria-label={TEXT.scope}>
            <option value={ROOT_ID}>{TEXT.allRequests}</option>
            {scopes.map(({ folder, path }) => (
              <option key={folder.id} value={folder.id}>{path.join(PATH_SEPARATOR)}</option>
            ))}
          </Select>
        </div>
        <LabeledNumberField label={TEXT.rate} min={1} blank={null} value={rate} disabled={isRunning} onCommit={setRate} />
        <LabeledNumberField label={TEXT.limit} min={1} blank={null} value={limit} disabled={isRunning} onCommit={setLimit} />
        {isRunning ? (
          <Button size="sm" variant="outline" className="ms-auto" onClick={actions.stop}>{TEXT.stop}</Button>
        ) : (
          <Button size="sm" className="ms-auto" disabled={!canStart} onClick={start}>{TEXT.start}</Button>
        )}
      </Toolbar>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {plan.length === 0 || variantCount(plan) === 0 ? (
          <FeatureEmpty surface="negative" title={TEXT.emptyTitle} description={TEXT.emptyHint} />
        ) : (
          <>
            <div className="flex flex-col gap-2 border-b border-border px-4 py-3">
              <p className="text-xs font-medium text-foreground">{TEXT.hostsTitle}</p>
              <p className="font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">{hosts.length > 0 ? hosts.join(", ") : TEXT.noHosts}</p>
              <Checkbox checked={isConfirmed} disabled={isRunning || hosts.length === 0} onChange={(event) => actions.setConfirmed(event.target.checked)} className="h-7 justify-start self-start">
                {TEXT.confirm}
              </Checkbox>
              <p role="status" className="text-xs text-muted-foreground">
                {isRunning || isDone ? TEXT.progress({ sent, total }) : TEXT.plan(total)}
              </p>
            </div>
            <VariantList plan={plan} />
            {isDone && findings.length === 0 && (
              <div className="px-4 py-3 text-xs text-muted-foreground">
                <p className="text-foreground">{TEXT.noFindings}</p>
                <p>{TEXT.noFindingsHint}</p>
              </div>
            )}
            {findings.length > 0 && <Findings findings={findings} />}
            {isDone && <p className="px-4 py-2 text-xs text-muted-foreground">{TEXT.done({ sent, count: findings.length })}</p>}
          </>
        )}
      </div>
    </Dialog>
  )
}
