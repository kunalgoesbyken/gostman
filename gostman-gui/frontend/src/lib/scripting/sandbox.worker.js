import { evaluateExtractors } from '../request/chaining'
import { installFromMessage } from '../i18n/core'
import { contractChecks } from '../specs/contract'
import { flowTurn } from '../flows/engine'
import { runJob } from './job'
import { errorLine, printable } from './console'
import { MESSAGE_REPLY, MESSAGE_RESULT, MESSAGE_SEND } from './messages'
import { remember } from './responseSlots'

const BLOCKED_GLOBALS = [
  'fetch', 'XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'WebTransport', 'EventSource', 'importScripts',
  'indexedDB', 'caches', 'BroadcastChannel', 'Worker', 'SharedWorker', 'RTCPeerConnection',
]

function removeGlobal(name) {
  for (let scope = self; scope; scope = Object.getPrototypeOf(scope)) {
    Reflect.deleteProperty(scope, name)
  }
}

BLOCKED_GLOBALS.forEach(removeGlobal)

const heldResponses = []
const responses = new Map()

function responseOf({ responseId, response }) {
  if (response) responses.set(responseId, response)
  remember(heldResponses, responseId)
  responses.forEach((_, id) => !heldResponses.includes(id) && responses.delete(id))
  return responses.get(responseId)
}

function run(job) {
  if (job.extractors) return { outcomes: evaluateExtractors(job.extractors, responseOf(job)) }
  if (job.contract) return { tests: contractChecks(job.contract.operation, job.contract.root, job.contract.response) }
  if (job.flowTurn) return { turn: flowTurn(job.flowTurn) }
  return runJob(job)
}

const pending = new Map()
let sequence = 0

self.hostSend = (target) => new Promise((resolve, reject) => {
  sequence += 1
  pending.set(sequence, { resolve, reject })
  self.postMessage({ type: MESSAGE_SEND, id: sequence, target })
})

const messageOf = (error) => (error instanceof Error ? error.message : printable(error))

const failure = (error) => {
  const message = messageOf(error)
  return { tests: [], logs: [errorLine(message)], error: message }
}

const unhandled = []

self.addEventListener('unhandledrejection', (event) => {
  event.preventDefault()
  unhandled.push(messageOf(event.reason))
})

self.hostRejections = () => unhandled.splice(0)

async function runSafely(job) {
  try {
    return await run(job)
  } catch (error) {
    return failure(error)
  }
}

function settle({ id, response, error }) {
  const entry = pending.get(id)
  if (!entry) return
  const { resolve, reject } = entry
  pending.delete(id)
  if (error) reject(new Error(error))
  else resolve(response)
}

self.onmessage = async ({ data }) => {
  if (installFromMessage(data)) return
  if (data.type === MESSAGE_REPLY) {
    settle(data)
    return
  }
  unhandled.length = 0
  self.postMessage({ type: MESSAGE_RESULT, result: await runSafely(data.job) })
}
