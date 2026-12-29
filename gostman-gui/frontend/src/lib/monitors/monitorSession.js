import { create } from 'zustand'
import { ROOT_ID } from '../tree/collectionTree'
import { createFlowRunner, runResults, useFlowRunStore } from '../flows/flowRunner'
import { requestsOfFlow } from '../flows/flowRequests'
import { normalizeFlow } from '../flows/model'
import { confirmProtected, unapprovedFor } from '../run/protectedGuard'
import { ENVIRONMENT_TEXT } from '../variables/environmentText'
import { MONITORS_TEXT } from './monitorsText'
import { createRunner, requestsToRun } from '../run/runner'
import { cancelExecution } from '../run/execution'
import { resolveLinks } from '../request/links'
import { applyConditionsOverride, CONDITIONS_NONE } from '../conditions/conditions'
import { iterationCount } from '../run/runData'
import { messageOf } from '../response/responseError'
import { readStoredJSON, removeStoredUnder, writeStored } from '../storage/storage'
import { clamp } from '../shell/layout'
import { useAppStore } from '../../store/appStore'
import { MODELESS_WINDOWS } from '../shell/dialogWindows'
import { showWindow } from '../shell/windowLayers'
import { workspacePathOf } from '../storage/workspacePath'
import { onLeaveWorkspace } from '../storage/leaveWorkspace'
import {
  EVENT_FAILED,
  EVENT_PASSED,
  KIND_FLOW,
  KIND_FOLDER,
  buildRecord,
  cleanerFor,
  eventFor,
  hiddenValues,
  noticeFor,
} from './monitorRecord'
import { MINUTE_MS } from '../time'

export const MIN_INTERVAL_MINUTES = 1
export const MAX_INTERVAL_MINUTES = 1440
const DEFAULT_INTERVAL_MINUTES = 15
export const INTERVALS = [
  { minutes: 1, key: 'm1' },
  { minutes: 5, key: 'm5' },
  { minutes: 15, key: 'm15' },
  { minutes: 30, key: 'm30' },
  { minutes: 60, key: 'h1' },
  { minutes: 360, key: 'h6' },
  { minutes: 720, key: 'h12' },
  { minutes: 1440, key: 'h24' },
]
const RETENTION = 200

const STORAGE_PREFIX = 'gostman.monitors:'
const NO_TAGS = { include: [], exclude: [] }
const QUIET = { start() {}, finish() {} }

export const useMonitorStore = create(() => ({
  isOpen: false,
  monitors: [],
  histories: {},
  running: {},
  nextRuns: {},
  hasData: {},
  failures: {},
  editing: null,
  drafts: 0,
  selectedId: '',
}))

const state = () => useMonitorStore.getState()
const patch = (changes) => useMonitorStore.setState(changes)
const app = () => useAppStore.getState()
const scopeOf = () => workspacePathOf(app())
const keyOf = () => `${STORAGE_PREFIX}${scopeOf()}`

export const forgetMonitors = () => removeStoredUnder(STORAGE_PREFIX)
const withKey = (table, id, value) => ({ ...table, [id]: value })
const without = (table, id) => Object.fromEntries(Object.entries(table).filter(([key]) => key !== id))

const blankMonitor = (targetKind = KIND_FOLDER, targetId = ROOT_ID) => ({
  id: '',
  name: '',
  kind: targetKind,
  targetId,
  environmentId: '',
  intervalMinutes: DEFAULT_INTERVAL_MINUTES,
  paused: false,
  dataName: '',
  notify: true,
  browserNotify: false,
  hasWebhook: false,
})

function normalizeMonitor(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || raw.id === '') return null
  const minutes = Math.round(Number(raw.intervalMinutes))
  return {
    ...blankMonitor(raw.kind === KIND_FLOW ? KIND_FLOW : KIND_FOLDER, typeof raw.targetId === 'string' ? raw.targetId : ROOT_ID),
    id: raw.id,
    name: String(raw.name || ''),
    environmentId: typeof raw.environmentId === 'string' ? raw.environmentId : '',
    intervalMinutes: clamp(Number.isFinite(minutes) ? minutes : DEFAULT_INTERVAL_MINUTES, MIN_INTERVAL_MINUTES, MAX_INTERVAL_MINUTES),
    paused: Boolean(raw.paused),
    dataName: typeof raw.dataName === 'string' ? raw.dataName : '',
    notify: raw.notify !== false,
    browserNotify: Boolean(raw.browserNotify),
    hasWebhook: Boolean(raw.hasWebhook),
  }
}

function loadDefinitions() {
  const parsed = readStoredJSON(keyOf(), [])
  return Array.isArray(parsed) ? parsed.map(normalizeMonitor).filter(Boolean) : []
}

const persistDefinitions = (monitors) => writeStored(keyOf(), JSON.stringify(monitors))

export const nameOfTarget = (monitor, appState) => {
  if (monitor.kind === KIND_FLOW) return appState.flows.find((flow) => flow.id === monitor.targetId)?.name || ''
  if (monitor.targetId === ROOT_ID) return MONITORS_TEXT.form.allRequests
  return appState.folders.find((folder) => folder.id === monitor.targetId)?.name || ''
}

const rowsFor = new Map()

const approvedMonitors = new Set()

const approvalKey = (monitor, environment) => `${monitor.id}:${environment.id}`

const inEnvironment = (environmentId) => (request) => (environmentId ? { ...request, givenEnvironmentId: environmentId } : request)

const WITHOUT_SIMULATION = { preset: CONDITIONS_NONE }

const pinnedFor = (environmentId) => (request) => applyConditionsOverride(inEnvironment(environmentId)(request), WITHOUT_SIMULATION)

export function createMonitorActions(backend, { execute }) {
  const history = backend.monitors
  const timers = new Map()
  const flights = new Set()
  let queue = Promise.resolve()
  let life = 0
  let isLeaving = false

  const declinePrompts = (asked) => async (names) => {
    asked.push(...names)
    return null
  }

  const executeIn = (environmentId, attended) => {
    const pin = pinnedFor(environmentId)
    if (attended) return (request, ...rest) => execute(pin(request), ...rest)
    return async (request, sendId) => {
      const asked = []
      const outcome = await execute(pin(request), sendId, declinePrompts(asked))
      return asked.length === 0 ? outcome : { ...outcome, response: { ...outcome.response, body: MONITORS_TEXT.needsAnswer([...new Set(asked)]) } }
    }
  }

  function stopFlights() {
    flights.forEach((flight) => {
      flight.isStopped = true
      flight.halt?.()
    })
  }

  async function runFolder(monitor, rows, attended, flight) {
    const results = []
    const runner = createRunner(backend, executeIn(monitor.environmentId, attended), app, { ...QUIET, add: (result) => results.push(result) })
    flight.halt = runner.stop
    const planned = requestsToRun(app(), monitor.targetId, NO_TAGS).length * iterationCount(rows, 0)
    await runner.start({ folderId: monitor.targetId, delayMs: 0, stopOnFailure: false, parallel: 1, rows, iterations: 0, tagFilter: NO_TAGS })
    return { results, planned, outcome: '' }
  }

  async function runFlow(monitor, attended, flight) {
    const flow = app().flows.find((candidate) => candidate.id === monitor.targetId)
    if (!flow) throw new Error(MONITORS_TEXT.form.targetRequired)
    const tabId = `monitor-${monitor.id}`
    const flowRunner = createFlowRunner(executeIn(monitor.environmentId, attended), (sendId) => cancelExecution(backend, sendId), app)
    flight.halt = () => flowRunner.stop(tabId)
    await flowRunner.start(tabId, normalizeFlow(flow))
    const run = useFlowRunStore.getState().runs[tabId]
    const results = runResults(run)
    flowRunner.discard(tabId)
    return { results, planned: results.length, outcome: run?.status === 'passed' ? 'passed' : 'failed' }
  }

  async function announce(monitor, record, previous) {
    const event = eventFor(record.passed, previous?.passed === false)
    const repeatedFailure = event === EVENT_FAILED && previous?.passed === false
    if (!monitor.notify || event === EVENT_PASSED || repeatedFailure) return
    const title = event === EVENT_FAILED ? MONITORS_TEXT.notifyTitleFailed(record.target || monitor.name) : MONITORS_TEXT.notifyTitleRecovered(record.target || monitor.name)
    if (monitor.hasWebhook && history.webhook) await history.webhook.notify(monitor.id, noticeFor(record, event))
    if (monitor.browserNotify && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(title, { body: MONITORS_TEXT.notifyBody({ failed: record.summary.failed, requests: record.summary.requests }) })
    }
  }

  async function execution(monitor, attended, flight) {
    const rows = rowsFor.get(monitor.id) || []
    const startedAt = new Date()
    const ran = monitor.kind === KIND_FLOW ? await runFlow(monitor, attended, flight) : await runFolder(monitor, rows, attended, flight)
    const appState = app()
    const inScope = (monitor.kind === KIND_FLOW ? resolveLinks(appState.requests) : requestsToRun(appState, monitor.targetId, NO_TAGS)).map(pinnedFor(monitor.environmentId))
    const environmentId = monitor.environmentId || appState.activeEnvironmentId
    return buildRecord({
      monitor,
      target: nameOfTarget(monitor, appState) || monitor.name,
      environment: appState.environments.find((candidate) => candidate.id === environmentId)?.name || '',
      startedAt,
      finishedAt: new Date(),
      ...ran,
      clean: cleanerFor(hiddenValues(appState, inScope, rows)),
    })
  }

  function requestsReached(monitor) {
    const appState = app()
    if (monitor.kind !== KIND_FLOW) return requestsToRun(appState, monitor.targetId, NO_TAGS).map(inEnvironment(monitor.environmentId))
    const flow = appState.flows.find((candidate) => candidate.id === monitor.targetId)
    return flow ? requestsOfFlow(flow, appState).map(inEnvironment(monitor.environmentId)) : []
  }

  async function approved(monitor, attended) {
    const reached = requestsReached(monitor)
    const waiting = unapprovedFor(app(), reached).filter((environment) => !approvedMonitors.has(approvalKey(monitor, environment)))
    if (waiting.length === 0) return true
    if (!attended) {
      patch({ failures: withKey(state().failures, monitor.id, ENVIRONMENT_TEXT.monitorWaiting(waiting.map((environment) => environment.name))) })
      return false
    }
    if (!(await confirmProtected(reached))) return false
    waiting.forEach((environment) => approvedMonitors.add(approvalKey(monitor, environment)))
    return true
  }

  async function perform(id, attended, mine) {
    const monitor = state().monitors.find((candidate) => candidate.id === id)
    if (mine !== life || isLeaving || !monitor || state().running[id] || (!attended && monitor.paused)) return
    if (monitor.dataName && !rowsFor.has(id)) {
      patch({ hasData: withKey(state().hasData, id, false) })
      return
    }
    if (!(await approved(monitor, attended))) return
    patch({ running: withKey(state().running, id, true), failures: without(state().failures, id) })
    const scope = scopeOf()
    const flight = { isStopped: false, halt: null }
    flights.add(flight)
    const isDiscarded = () => mine !== life || flight.isStopped
    const report = (reason) => {
      patch({ failures: withKey(state().failures, id, reason) })
      if (!attended && monitor.notify) app().showNotice(MONITORS_TEXT.notReported(monitor.name, reason))
    }
    try {
      let record
      try {
        record = { ...(await execution(monitor, attended, flight)), monitor: id }
      } catch (error) {
        if (!isDiscarded()) report(error?.message || MONITORS_TEXT.runFailed)
        return
      }
      if (isDiscarded()) return
      const previous = state().histories[id]?.at(-1)
      try {
        await history.save(scope, record, RETENTION)
      } catch (error) {
        report(messageOf(error))
        return
      }
      if (isDiscarded()) return
      patch({ histories: withKey(state().histories, id, [...(state().histories[id] || []), record].slice(-RETENTION)) })
      await announce(monitor, record, previous).catch((error) => patch({ failures: withKey(state().failures, id, messageOf(error)) }))
    } finally {
      flights.delete(flight)
      patch({ running: without(state().running, id) })
    }
  }

  const runQueued = (id, attended) => {
    const mine = life
    queue = queue.then(() => perform(id, attended, mine)).catch(() => {})
    return queue
  }

  const runNow = (id) => runQueued(id, true)

  function unschedule(id) {
    clearTimeout(timers.get(id))
    timers.delete(id)
    patch({ nextRuns: without(state().nextRuns, id) })
  }

  function schedule(monitor) {
    unschedule(monitor.id)
    if (monitor.paused) return
    const delay = monitor.intervalMinutes * MINUTE_MS
    const mine = life
    patch({ nextRuns: withKey(state().nextRuns, monitor.id, Date.now() + delay) })
    timers.set(monitor.id, setTimeout(async () => {
      await runQueued(monitor.id, false)
      const current = state().monitors.find((candidate) => candidate.id === monitor.id)
      if (current && mine === life) schedule(current)
    }, delay))
  }

  async function adopt(monitors) {
    const mine = life
    timers.forEach((_, id) => unschedule(id))
    patch({ monitors, histories: {} })
    monitors.forEach(schedule)
    const records = await history.runs(scopeOf()).catch(() => [])
    if (mine !== life) return
    const histories = {}
    monitors.forEach((monitor) => {
      histories[monitor.id] = records.filter((record) => record.monitor === monitor.id).sort((first, second) => (first.id < second.id ? -1 : 1))
    })
    patch({ histories })
  }

  const commit = (monitors) => {
    persistDefinitions(monitors)
    patch({ monitors })
  }

  const startDraft = (draft) => patch({ editing: draft, drafts: state().drafts + 1 })

  const draftFor = (target) => ({ ...blankMonitor(target.kind, target.id), dataName: target.data?.name ?? '', rows: target.data?.rows })

  function open(target) {
    const wasOpen = state().isOpen
    if (target) startDraft(draftFor(target))
    patch({ isOpen: true, selectedId: state().selectedId || state().monitors[0]?.id || '' })
    if (wasOpen) showWindow(MODELESS_WINDOWS.monitors.id)
  }

  const close = () => patch({ isOpen: false, editing: null })
  const select = (id) => patch({ selectedId: id, editing: null })
  const startNew = () => startDraft(blankMonitor())
  const startEdit = (id) => patch({ editing: state().monitors.find((monitor) => monitor.id === id) || null })
  const cancelEdit = () => patch({ editing: null })

  async function save(draft, webhookAddress, rows) {
    const isNew = draft.id === ''
    const id = isNew ? `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` : draft.id
    let hasWebhook = draft.hasWebhook
    if (history.webhook) {
      if (webhookAddress.trim()) {
        await history.webhook.save(id, webhookAddress.trim())
        hasWebhook = true
      } else if (!draft.notify && draft.hasWebhook) {
        await history.webhook.remove(id)
        hasWebhook = false
      }
    }
    if (rows) rowsFor.set(id, rows)
    if (rows === null) rowsFor.delete(id)
    patch({ hasData: withKey(state().hasData, id, rowsFor.has(id)) })
    const monitor = normalizeMonitor({ ...draft, id, hasWebhook, dataName: rowsFor.has(id) || rows === undefined ? draft.dataName : '' })
    const monitors = isNew ? [...state().monitors, monitor] : state().monitors.map((candidate) => (candidate.id === id ? monitor : candidate))
    commit(monitors)
    schedule(monitor)
    patch({ editing: null, selectedId: id })
  }

  async function remove(id) {
    unschedule(id)
    rowsFor.delete(id)
    if (history.webhook) await history.webhook.remove(id).catch(() => {})
    commit(state().monitors.filter((monitor) => monitor.id !== id))
    patch({ histories: without(state().histories, id), selectedId: state().selectedId === id ? '' : state().selectedId })
  }

  function confirmRemove(id) {
    const monitor = state().monitors.find((candidate) => candidate.id === id)
    if (monitor) app().showConfirm(MONITORS_TEXT.deleteTitle, MONITORS_TEXT.deleteMessage(monitor.name), () => remove(id), null, 'destructive')
  }

  function setPaused(ids, paused) {
    const changed = new Set(ids)
    const monitors = state().monitors.map((monitor) => (changed.has(monitor.id) ? { ...monitor, paused } : monitor))
    commit(monitors)
    monitors.filter((monitor) => changed.has(monitor.id)).forEach(schedule)
  }

  const idsWhere = (paused) => state().monitors.filter((monitor) => monitor.paused === paused).map((monitor) => monitor.id)

  const togglePause = (id) => setPaused([id], !state().monitors.find((monitor) => monitor.id === id)?.paused)

  function start() {
    life += 1
    adopt(loadDefinitions())
    let path = scopeOf()
    const stopWatching = useAppStore.subscribe((next) => {
      const current = workspacePathOf(next)
      if (current === path) return
      path = current
      life += 1
      stopFlights()
      adopt(loadDefinitions())
    })
    const stopLeaving = onLeaveWorkspace({
      stop: async () => {
        isLeaving = true
        stopFlights()
        await queue
      },
      resume: () => {
        isLeaving = false
      },
    })
    return () => {
      life += 1
      stopWatching()
      stopLeaving()
      timers.forEach((timer) => clearTimeout(timer))
      timers.clear()
      patch({ nextRuns: {} })
    }
  }

  return {
    start,
    open,
    close,
    select,
    startNew,
    startEdit,
    cancelEdit,
    save,
    confirmRemove,
    togglePause,
    pauseAll: () => setPaused(idsWhere(false), true),
    resumeAll: () => setPaused(idsWhere(true), false),
    runNow,
    hasWebhooks: Boolean(history.webhook),
  }
}
