import SandboxWorker from './sandbox.worker.js?worker'
import { omit } from '../dataUtils'
import { catalogueMessage } from '../i18n/core'
import { errorLine } from './console'
import { scriptAllowance } from './limits'
import { SCRIPT_RUNTIME_TEXT } from './scriptRuntimeText'
import { MESSAGE_REPLY, MESSAGE_RESULT, MESSAGE_SEND, MESSAGE_START } from './messages'
import { remember } from './responseSlots'

export { applyRequestEdits, requestSubject, responseSubject } from './subjects'

const NO_SEND = 'sendRequest is not available here.'

const failure = (error) => ({ tests: [], logs: [errorLine(error)], error })

const CANCELLED_RUN = { tests: [], logs: [], error: '' }

async function answer(worker, { id, target }, send, signal) {
  try {
    worker.postMessage({ type: MESSAGE_REPLY, id, response: await send(JSON.parse(target), signal) })
  } catch (error) {
    worker.postMessage({ type: MESSAGE_REPLY, id, error: error.message })
  }
}

const refuseSend = () => Promise.reject(new Error(NO_SEND))

function startWorker() {
  const worker = new SandboxWorker()
  const language = catalogueMessage()
  if (language) worker.postMessage(language)
  return worker
}

const responseIds = new WeakMap()
let lastResponseId = 0

function idOf(response) {
  if (!responseIds.has(response)) responseIds.set(response, ++lastResponseId)
  return responseIds.get(response)
}

function forWorker(job, worker) {
  if (job.responseId === undefined) return job
  worker.heldResponses ??= []
  const isHeld = worker.heldResponses.includes(job.responseId)
  remember(worker.heldResponses, job.responseId)
  if (!isHeld) return job
  return omit(job, 'response')
}

const hasScript = (job) => typeof job.script === 'string' && job.script.trim() !== ''

const IDLE_CHECK_WORKERS = 4
const MOST_SPARE_WORKERS = 4
const KEEP_WARM_MS = 30_000
const idleCheckWorkers = []
const spareWorkers = []
let wantedSpares = 2
let coolDown = 0

const terminateAll = (workers) => workers.splice(0).forEach((worker) => worker.terminate())

function coolOff() {
  terminateAll(spareWorkers)
  terminateAll(idleCheckWorkers)
  wantedSpares = 2
}

function keepWarm() {
  clearTimeout(coolDown)
  coolDown = setTimeout(coolOff, KEEP_WARM_MS)
}

function dropFrom(workers, worker) {
  const index = workers.indexOf(worker)
  if (index !== -1) workers.splice(index, 1)
  worker.terminate()
}

function addSpare() {
  const worker = startWorker()
  worker.onerror = () => dropFrom(spareWorkers, worker)
  spareWorkers.push(worker)
}

function refillSpares() {
  setTimeout(() => {
    while (spareWorkers.length < wantedSpares) addSpare()
  })
}

export const sizeSandboxPool = (parallel) => {
  wantedSpares = Math.min(Math.max(parallel, 1) + 1, MOST_SPARE_WORKERS)
}

function scriptWorker() {
  const worker = spareWorkers.shift() || startWorker()
  refillSpares()
  return worker
}

const checkWorker = () => idleCheckWorkers.pop() || startWorker()

function release(worker, isReusable) {
  if (isReusable && idleCheckWorkers.length < IDLE_CHECK_WORKERS) {
    worker.onerror = () => dropFrom(idleCheckWorkers, worker)
    idleCheckWorkers.push(worker)
  } else worker.terminate()
}

function runInWorker(job, send, allowance, isReusable, signal) {
  keepWarm()
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(CANCELLED_RUN)
      return
    }
    const worker = isReusable ? checkWorker() : scriptWorker()
    const sends = new AbortController()
    let timer = 0
    const finish = (result, isHealthy) => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', cancel)
      worker.onmessage = null
      worker.onerror = null
      if (!isHealthy) sends.abort()
      release(worker, isReusable && isHealthy)
      keepWarm()
      resolve(result)
    }
    const cancel = () => finish(CANCELLED_RUN, false)
    signal?.addEventListener('abort', cancel, { once: true })
    timer = setTimeout(() => finish(failure(allowance.message), false), allowance.limit)
    worker.onmessage = ({ data }) => {
      if (data.type === MESSAGE_RESULT) finish(data.result, true)
      if (data.type === MESSAGE_SEND) answer(worker, data, send, sends.signal)
    }
    worker.onerror = (event) => finish(failure(event.message || SCRIPT_RUNTIME_TEXT.notStarted), false)
    worker.postMessage({ type: MESSAGE_START, job: forWorker(job, worker) })
  })
}

export function runInSandbox(job, send = refuseSend, timeoutMs = 0, signal) {
  const isReusable = !hasScript(job)
  return runInWorker(job, send, scriptAllowance(timeoutMs, !isReusable), isReusable, signal)
}

export const extractInSandbox = (extractors, response, allowance) => runInWorker({ extractors, response, responseId: idOf(response) }, refuseSend, allowance, true)

export const checkContractInSandbox = (contract, allowance) => runInWorker({ contract }, refuseSend, allowance, true)

export const flowTurnInSandbox = (flowTurn, allowance) => runInWorker({ flowTurn }, refuseSend, allowance, true)
