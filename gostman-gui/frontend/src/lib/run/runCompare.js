import limits from '../../../../../monitor/compare.json'

export const COMPARE_LIMITS = limits

export const KIND_ADDED = 'added'
export const KIND_REMOVED = 'removed'
export const KIND_CHANGED = 'changed'
export const DURATION_SLOWER = 'slower'
export const DURATION_FASTER = 'faster'
export const STATE_PASSED = 'passed'
export const STATE_FAILED = 'failed'
export const STATE_SKIPPED = 'skipped'
export const STATE_HANDLED = 'handled'

const identity = (text) => text
const PERCENT = 100

const pathOf = (result) => `${result.folder ? `${result.folder}/` : ''}${result.name}`

export const entryOf = (result, clean = identity) => ({
  id: result.id || '',
  iteration: result.iteration || 0,
  name: result.iteration > 0 ? `${pathOf(result)} [iteration ${result.iteration}]` : pathOf(result),
  method: result.method,
  status: clean(result.status || ''),
  statusCode: result.statusCode || 0,
  durationMs: Math.round(result.durationMs || 0),
  skipped: Boolean(result.skipped),
  handled: Boolean(result.handled),
  failed: Boolean(result.hasFailed) && !result.handled && !result.skipped,
  error: result.hasFailed ? clean(result.error || '') : '',
  checks: (result.tests || []).length,
  failedChecks: (result.tests || []).filter((test) => !test.passed).map((test) => ({ name: clean(test.name || ''), message: clean(test.message || '') })),
})

export function stateOf(entry) {
  if (entry.skipped) return STATE_SKIPPED
  if (entry.handled) return STATE_HANDLED
  return entry.failed ? STATE_FAILED : STATE_PASSED
}

const isAnswered = (entry) => !entry.skipped && entry.statusCode > 0

const statusOf = (entry) => (entry.skipped ? STATE_SKIPPED : entry.statusCode)

const hasNoId = (entry) => !entry.id

function keyed(entries, byName) {
  const seen = new Map()
  return entries.map((entry) => {
    const base = byName || hasNoId(entry) ? `name:${entry.name}` : `id:${entry.iteration || 0}:${entry.id}`
    const position = (seen.get(base) || 0) + 1
    seen.set(base, position)
    return { key: `${base}#${position}`, entry }
  })
}

function newlyFailing(from, to) {
  const known = new Set((from || []).map((check) => check.name))
  const names = []
  for (const check of to || []) {
    if (!known.has(check.name)) {
      known.add(check.name)
      names.push(check.name)
    }
  }
  return names
}

function durationChange(previous, current) {
  if (!isAnswered(previous) || !isAnswered(current)) return ''
  const delta = current.durationMs - previous.durationMs
  const size = Math.abs(delta)
  if (size < limits.durationChangeMs || size * PERCENT < limits.durationChangePercent * previous.durationMs) return ''
  return delta > 0 ? DURATION_SLOWER : DURATION_FASTER
}

function compareEntries(previous, current) {
  const change = {
    name: current.name,
    kind: KIND_CHANGED,
    previous,
    current,
    status: statusOf(previous) !== statusOf(current),
    outcome: stateOf(previous) !== stateOf(current),
    duration: durationChange(previous, current),
    newFailures: newlyFailing(previous.failedChecks, current.failedChecks),
    fixed: newlyFailing(current.failedChecks, previous.failedChecks),
  }
  change.regression = (current.failed && !previous.failed) || change.newFailures.length > 0 || (change.status && isAnswered(previous) && previous.statusCode < limits.errorStatus) || change.duration === DURATION_SLOWER
  const isChanged = change.status || change.outcome || change.duration !== '' || change.newFailures.length > 0 || change.fixed.length > 0
  return isChanged ? change : null
}

export function compareRuns(previous, current) {
  const comparison = {
    environment: current.environment || '',
    previousEnvironment: previous.environment || '',
    byName: false,
    tooLarge: false,
    unchanged: 0,
    changes: [],
  }
  if (previous.requests.length > limits.maxRequests || current.requests.length > limits.maxRequests) return { ...comparison, tooLarge: true }
  comparison.byName = previous.requests.some(hasNoId) || current.requests.some(hasNoId)
  const before = new Map(keyed(previous.requests, comparison.byName).map(({ key, entry }) => [key, entry]))
  const now = keyed(current.requests, comparison.byName)
  for (const { key, entry } of now) {
    const earlier = before.get(key)
    if (earlier === undefined) {
      comparison.changes.push({ name: entry.name, kind: KIND_ADDED, current: entry, regression: false })
      continue
    }
    before.delete(key)
    const change = compareEntries(earlier, entry)
    if (change) comparison.changes.push(change)
    else comparison.unchanged += 1
  }
  before.forEach((entry) => comparison.changes.push({ name: entry.name, kind: KIND_REMOVED, previous: entry, regression: false }))
  return comparison
}

export const regressionsOf = (comparison) => comparison.changes.filter((change) => change.regression).length

export const countOfKind = (comparison, kind) => comparison.changes.filter((change) => change.kind === kind).length
