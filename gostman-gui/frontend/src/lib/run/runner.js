import { buildCollectionTree, collectRequests, inheritedTags } from '../tree/collectionTree'
import { rememberPrompts } from './execution'
import { STEP_RUN } from '../features/onboarding'
import { iterationCount, iterationVariables, withdrawnValues } from './runData'
import { createFlowFollower } from './runFlow'
import { sizeSandboxPool } from '../scripting/sandbox'
import { applyConditionsOverride, NO_CONDITIONS } from '../conditions/conditions'
import { withRunStreamBudget } from './runStream'
import { isSocketAddress } from '../realtime/socketSessions'
import { matchesTags } from '../request/tags'
import { resolveLinks } from '../request/links'
import { folderChain } from '../variables/variableScopes'
import { RUNNER_TEXT } from './runnerText'
import { environmentFor, useAppStore, variableTextFor } from '../../store/appStore'
import { pause } from '../dataUtils'

const BODY_LIMIT = 64 * 1024
const BASE64 = 'base64'
const FOLDER_SEPARATOR = '/'

const store = () => useAppStore.getState()

const folderPath = (folderId) => folderChain(store().folders, folderId).map((folder) => folder.name).join(FOLDER_SEPARATOR)

const identify = ({ id, name, method, url, folderId, givenEnvironmentId }) => ({ id, name, method, url, folder: folderPath(folderId), environmentId: givenEnvironmentId })

const flagged = (result, problem) => ({ ...result, error: [result.error, problem].filter(Boolean).join('\n'), hasFailed: true })

export const skipped = (request, reason, flow = { action: '' }) => ({ ...identify(request), skipped: reason, tests: [], logs: [], flow, hasFailed: false })

const brokenLink = (request, iteration) => ({
  ...identify(request),
  iteration,
  resolvedUrl: '',
  status: '',
  statusCode: 0,
  isAnswered: false,
  error: request.linkProblem,
  unresolved: [],
  durationMs: 0,
  tests: [],
  logs: [],
  flow: { action: '' },
  hasFailed: true,
})

function capture(request, response) {
  const isBinary = response.bodyEncoding === BASE64
  const body = isBinary ? `(binary body, ${response.size} bytes)` : response.body.slice(0, BODY_LIMIT)
  return {
    request: { method: request.method, url: request.url, headers: request.headers, body: request.body },
    response: {
      headers: response.headers || [],
      body,
      contentType: response.contentType,
      size: response.size,
      truncated: !isBinary && (response.truncated || response.body.length > BODY_LIMIT),
    },
  }
}

export function runResult(request, { response, tests, resolvedUrl, operation = '', spec = '' }, iteration = 0) {
  const failures = tests.results.filter((result) => !result.passed)
  return {
    ...identify(request),
    iteration,
    resolvedUrl,
    status: response.status,
    statusCode: response.statusCode,
    protocol: response.protocol,
    streamEnd: response.streamEnd,
    isAnswered: !response.error,
    error: response.error ? response.body : tests.error,
    unresolved: response.unresolved || [],
    durationMs: response.durationMs,
    tests: tests.results,
    logs: tests.logs,
    visualization: tests.visualization,
    flow: tests.flow,
    operation,
    spec,
    hasFailed: Boolean(response.error) || Boolean(response.failed) || tests.error !== '' || failures.length > 0,
    exchange: capture(request, response),
  }
}

export const NO_TAG_FILTER = { include: [], exclude: [] }

const filtersTags = ({ include = [], exclude = [] }) => include.length > 0 || exclude.length > 0

export function requestsInScope({ folders, requests, sharedOrder }, folderId, tagFilter) {
  const scoped = resolveLinks(collectRequests(buildCollectionTree(folders, requests, sharedOrder), folderId), requests)
  if (!filtersTags(tagFilter)) return scoped
  const tagsOf = inheritedTags(folders)
  return scoped.filter((request) => matchesTags(tagsOf(request), tagFilter))
}

export function requestsToRun(state, folderId, tagFilter) {
  const excluded = new Set(state.runExclusions[folderId])
  return requestsInScope(state, folderId, tagFilter).filter((request) => !excluded.has(request.id))
}

export function sessionGiver(before) {
  let given = {}
  return (next) => {
    const { restored, forgotten } = withdrawnValues(before, given, store().sessionVariables)
    store().storeSessionVariables({ ...restored, ...next }, forgotten)
    given = next
  }
}

const STORE_SINK = {
  start: (planned) => store().startRun(planned),
  add: (result) => store().addRunResult(result),
  finish: () => store().finishRun(),
}

const inStartingEnvironment = (request) => ({ ...request, givenEnvironmentId: environmentFor(store(), request)?.id })

export function createRunner(backend, execute, sink = STORE_SINK) {
  let current = null
  let sequence = 0
  let lastRun = null

  async function runOne(run, request, iteration) {
    if (request.linkProblem) return brokenLink(request, iteration)
    if (isSocketAddress(request.url, variableTextFor(store(), request))) return skipped(request, RUNNER_TEXT.socketSkipped)
    sequence += 1
    const sendId = `run-${sequence}`
    run.sendIds.add(sendId)
    const outcome = await execute(withRunStreamBudget(request), sendId, run.prompts)
    run.sendIds.delete(sendId)
    if (outcome.skipped) return skipped(request, outcome.skipped, outcome.tests.flow)
    return runResult(request, outcome, iteration)
  }

  async function runIteration(run, requests, iteration, options) {
    const queue = [...requests]
    const workers = Math.min(Math.max(options.parallel, 1), queue.length)
    const { follow, passedOver } = createFlowFollower(run, requests, queue, { isParallel: workers > 1, iteration })
    const attempted = new Set()
    const lanes = Array.from({ length: workers }, async () => {
      while (queue.length > 0 && !run.isStopped && !run.isHalted) {
        const request = queue.shift()
        attempted.add(request)
        const outcome = await runOne(run, request, iteration)
        if (run.isStopped) return
        const problem = follow(outcome.flow, request)
        const result = problem ? flagged(outcome, problem) : outcome
        sink.add(result)
        if (options.stopOnFailure && result.hasFailed) run.isHalted = true
        if (options.delayMs > 0 && !run.isHalted) await pause(options.delayMs)
      }
    })
    await Promise.all(lanes)
    if (run.isStopped) return
    passedOver.forEach((reason, request) => {
      if (!attempted.has(request)) sink.add({ ...skipped(request, reason), iteration })
    })
  }

  async function start({ folderId, delayMs, stopOnFailure, parallel = 1, rows = [], iterations = 0, tagFilter = NO_TAG_FILTER, conditions = NO_CONDITIONS }) {
    const run = { isStopped: false, isHalted: false, sendIds: new Set(), prompts: rememberPrompts(), giveSession: sessionGiver(store().sessionVariables) }
    current = run
    const requests = requestsToRun(store(), folderId, tagFilter).map(inStartingEnvironment).map((request) => applyConditionsOverride(request, conditions))
    const count = iterationCount(rows, iterations)
    const isIterating = rows.length > 0 || count > 1
    sizeSandboxPool(parallel)
    lastRun = { startedAt: new Date(), planned: requests.length * count, iterations: isIterating ? count : 0, parallel, finishedAt: null }
    sink.start(lastRun.planned)
    store().completeOnboardingStep(STEP_RUN)
    for (let iteration = 0; iteration < count && !run.isStopped && !run.isHalted; iteration += 1) {
      if (isIterating) run.giveSession(iterationVariables(rows, iteration, count))
      await runIteration(run, requests, isIterating ? iteration + 1 : 0, { delayMs, stopOnFailure, parallel })
    }
    if (isIterating) run.giveSession({})
    if (current !== run) return
    lastRun.finishedAt = new Date()
    sink.finish()
  }

  function stop() {
    if (!current) return
    current.isStopped = true
    current.giveSession({})
    current.sendIds.forEach((sendId) => backend.cancel(sendId))
    current = null
    sink.finish()
  }

  const describeRun = () => lastRun && { ...lastRun, finishedAt: lastRun.finishedAt || new Date() }

  return { start, stop, describeRun }
}
