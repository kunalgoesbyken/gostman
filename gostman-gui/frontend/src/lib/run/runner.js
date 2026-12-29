import { buildCollectionTree, collectRequests, inheritedTags } from '../tree/collectionTree'
import { cancelExecution, rememberPrompts } from './execution'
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
import { incompleteTextOf } from '../response/responseError'
import { environmentFor, variableTextFor } from '../../store/selectors'
import { pause } from '../dataUtils'
import { keepingToken } from './keepToken'
import { SAFE_METHODS } from '../request/httpMethods'
import { KILOBYTE } from '../byteUnits'
import { ENCODING_BASE64 } from '../base64'

const BODY_LIMIT = 64 * KILOBYTE
const FOLDER_SEPARATOR = '/'

export const folderPathOf = (state) => (folderId) => folderChain(state().folders, folderId).map((folder) => folder.name).join(FOLDER_SEPARATOR)

const identify = ({ id, name, method, url, folderId, givenEnvironmentId }, folderPath) => ({ id, name, method, url, folder: folderPath(folderId), environmentId: givenEnvironmentId })

const extractKey = (scope, name) => `${scope}\n${name}`

const flagged = (result, problem) => ({ ...result, error: [result.error, problem].filter(Boolean).join('\n'), hasFailed: true })

export const skipped = (request, reason, folderPath, flow = { action: '' }) => ({ ...identify(request, folderPath), skipped: reason, tests: [], logs: [], flow, hasFailed: false })

const brokenLink = (request, iteration, folderPath) => ({
  ...identify(request, folderPath),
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
  const isBinary = response.bodyEncoding === ENCODING_BASE64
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

export function runResult(request, { response, tests, resolvedUrl, operation = '', spec = '' }, iteration = 0, folderPath) {
  const failures = tests.results.filter((result) => !result.passed)
  return {
    ...identify(request, folderPath),
    iteration,
    resolvedUrl,
    status: response.status,
    statusCode: response.statusCode,
    protocol: response.protocol,
    streamEnd: response.streamEnd,
    isAnswered: !response.error,
    error: response.error ? response.body : [tests.error, incompleteTextOf(response)].filter(Boolean).join('\n'),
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

export const changesData = (request) => !SAFE_METHODS.includes(String(request.method).toUpperCase())

export const isGet = (request) => String(request.method).toUpperCase() === 'GET'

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

export function sessionGiver(state, before) {
  let given = {}
  return (next) => {
    const { restored, forgotten } = withdrawnValues(before, given, state().sessionVariables)
    state().storeSessionVariables({ ...restored, ...next }, forgotten)
    given = next
  }
}

const RESULT_FLUSH_MS = 100

function storeSink(state) {
  let queued = []
  let timer = 0
  const flush = () => {
    clearTimeout(timer)
    timer = 0
    if (queued.length === 0) return
    const batch = queued
    queued = []
    state().addRunResults(batch)
  }
  return {
    start: (planned, folderId) => {
      queued = []
      state().startRun(planned, folderId)
    },
    add: (result) => {
      queued.push(result)
      if (!timer) timer = setTimeout(flush, RESULT_FLUSH_MS)
    },
    finish: () => {
      flush()
      state().finishRun()
    },
  }
}

const inStartingEnvironment = (state) => (request) => ({ ...request, givenEnvironmentId: environmentFor(state(), request)?.id })

export function createRunner(backend, execute, state, sink = storeSink(state)) {
  const folderPath = folderPathOf(state)
  const executeKeepingToken = keepingToken(execute, state)
  let current = null
  let sequence = 0
  let lastRun = null

  function settleExtraction(run, request, extraction, iteration) {
    Object.entries(extraction?.written ?? {}).forEach(([scope, names]) => names.forEach((name) => run.extracted.set(extractKey(scope, name), iteration)))
    return (extraction?.missed ?? []).map(({ name, scope, reason }) => {
      const key = extractKey(scope, name)
      const isStale = run.extracted.get(key) < iteration
      if (isStale) {
        state().applyVariableWrites({ [scope]: { [name]: null } }, request)
        run.extracted.delete(key)
      }
      return { name, reason, isCleared: isStale }
    })
  }

  async function runOne(run, request, iteration) {
    if (request.linkProblem) return brokenLink(request, iteration, folderPath)
    if (isSocketAddress(request.url, variableTextFor(state(), request))) return skipped(request, RUNNER_TEXT.socketSkipped, folderPath)
    sequence += 1
    const sendId = `run-${sequence}`
    run.sendIds.add(sendId)
    const outcome = await executeKeepingToken(withRunStreamBudget(request), sendId, run.prompts)
    run.sendIds.delete(sendId)
    if (outcome.skipped) return skipped(request, outcome.skipped, folderPath, outcome.tests.flow)
    const result = runResult(request, outcome, iteration, folderPath)
    const extractMisses = settleExtraction(run, request, outcome.extraction, iteration)
    return extractMisses.length > 0 ? { ...result, extractMisses } : result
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
      if (!attempted.has(request)) sink.add({ ...skipped(request, reason, folderPath), iteration })
    })
  }

  async function start({ folderId, delayMs, stopOnFailure, parallel = 1, rows = [], iterations = 0, tagFilter = NO_TAG_FILTER, conditions = NO_CONDITIONS }) {
    const run = { isStopped: false, isHalted: false, extracted: new Map(), sendIds: new Set(), prompts: rememberPrompts(), giveSession: sessionGiver(state, state().sessionVariables) }
    current = run
    const requests = requestsToRun(state(), folderId, tagFilter).map(inStartingEnvironment(state)).map((request) => applyConditionsOverride(request, conditions))
    const count = iterationCount(rows, iterations)
    const isIterating = rows.length > 0 || count > 1
    sizeSandboxPool(parallel)
    lastRun = { startedAt: new Date(), planned: requests.length * count, iterations: isIterating ? count : 0, parallel, finishedAt: null }
    sink.start(lastRun.planned, folderId)
    state().completeOnboardingStep(STEP_RUN)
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
    current.sendIds.forEach((sendId) => cancelExecution(backend, sendId))
    current = null
    sink.finish()
  }

  const describeRun = () => lastRun && { ...lastRun, finishedAt: lastRun.finishedAt || new Date() }

  return { start, stop, describeRun }
}
