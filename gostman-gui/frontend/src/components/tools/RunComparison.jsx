import { useState } from "react"
import { Button } from "../ui/button"
import { DisclosureSummary } from "../ui/disclosure"
import { Badge } from "../ui/badge"
import { COMPARE_LIMITS, DURATION_SLOWER, KIND_ADDED, KIND_CHANGED, KIND_REMOVED, countOfKind, regressionsOf, stateOf } from "../../lib/run/runCompare"
import { formatList } from "../../lib/i18n/format"
import { RUNNER_TEXT } from "../../lib/run/runnerText"
import { HOVER_FILL } from "../ui/interactive"

const TEXT = RUNNER_TEXT.compare

const statusText = (entry) => (entry.skipped ? RUNNER_TEXT.outcomes.skipped : entry.statusCode || TEXT.noResponse)

const kindOf = (change) => (change.regression ? "regression" : change.kind)

const KIND_VARIANT = { regression: "serverError", [KIND_CHANGED]: "clientError", [KIND_ADDED]: "redirect", [KIND_REMOVED]: "default" }

function detailsOf(change) {
  if (change.kind === KIND_ADDED) return TEXT.newRequest({ status: statusText(change.current), duration: RUNNER_TEXT.duration(change.current.durationMs) })
  if (change.kind === KIND_REMOVED) return TEXT.goneRequest
  const parts = []
  if (change.status) parts.push(TEXT.status({ from: statusText(change.previous), to: statusText(change.current) }))
  if (change.outcome) parts.push(TEXT.state({ from: RUNNER_TEXT.outcomes[stateOf(change.previous)], to: RUNNER_TEXT.outcomes[stateOf(change.current)] }))
  if (change.duration) {
    const message = change.duration === DURATION_SLOWER ? TEXT.slower : TEXT.faster
    parts.push(message({ from: RUNNER_TEXT.duration(change.previous.durationMs), to: RUNNER_TEXT.duration(change.current.durationMs) }))
  }
  if (change.newFailures.length > 0) parts.push(TEXT.nowFailing({ names: formatList(change.newFailures) }))
  if (change.fixed.length > 0) parts.push(TEXT.nowPassing({ names: formatList(change.fixed) }))
  return parts.join(" · ")
}

function ChangeRow({ change }) {
  const kind = kindOf(change)
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-4 py-1 text-xs">
      <Badge variant={KIND_VARIANT[kind]}>{TEXT.kinds[kind]}</Badge>
      <span className="min-w-[5rem] truncate text-foreground" title={change.name}>{change.name}</span>
      <span className="min-w-0 flex-1 text-muted-foreground [overflow-wrap:anywhere]">{detailsOf(change)}</span>
    </li>
  )
}

function Notes({ comparison }) {
  return (
    <>
      {comparison.byName && <p className="px-4 py-1 text-xs text-muted-foreground">{TEXT.byName}</p>}
      {comparison.environment !== comparison.previousEnvironment && (
        <p className="px-4 py-1 text-xs text-muted-foreground">
          {TEXT.environment({ from: comparison.previousEnvironment || TEXT.noEnvironment, to: comparison.environment || TEXT.noEnvironment })}
        </p>
      )}
    </>
  )
}

const summaryOf = (comparison) => TEXT.summary({
  regressions: regressionsOf(comparison),
  changed: countOfKind(comparison, KIND_CHANGED),
  added: countOfKind(comparison, KIND_ADDED),
  removed: countOfKind(comparison, KIND_REMOVED),
  unchanged: comparison.unchanged,
})

export function RunChanges({ comparison }) {
  const [shown, setShown] = useState(COMPARE_LIMITS.listedChanges)
  if (comparison.tooLarge) return <p className="px-4 py-1 text-xs text-muted-foreground">{TEXT.tooLarge({ count: COMPARE_LIMITS.maxRequests })}</p>
  const hidden = comparison.changes.length - shown
  return (
    <>
      <p role="status" className="px-4 py-1 text-xs text-muted-foreground">
        {comparison.changes.length === 0 ? TEXT.none : summaryOf(comparison)}
      </p>
      <Notes comparison={comparison} />
      {comparison.changes.length > 0 && (
        <ul aria-label={TEXT.list}>
          {comparison.changes.slice(0, shown).map((change, index) => <ChangeRow key={index} change={change} />)}
        </ul>
      )}
      {hidden > 0 && (
        <div className="flex justify-center py-1">
          <Button variant="ghost" size="sm" onClick={() => setShown(shown + COMPARE_LIMITS.listedChanges)}>{RUNNER_TEXT.showMore(hidden)}</Button>
        </div>
      )}
    </>
  )
}

export function RunComparison({ comparison }) {
  return (
    <details className="group border-b border-border">
      <DisclosureSummary className={`min-h-9 flex-wrap gap-x-3 px-4 py-1 text-xs font-medium text-foreground ${HOVER_FILL}`}>
        {TEXT.title}
        {comparison && !comparison.tooLarge && comparison.changes.length > 0 && <span className="font-normal text-muted-foreground">{summaryOf(comparison)}</span>}
      </DisclosureSummary>
      <div className="pb-1.5">
        {comparison ? <RunChanges comparison={comparison} /> : <p className="px-4 py-1 text-xs text-muted-foreground">{TEXT.noPrevious}</p>}
      </div>
    </details>
  )
}
