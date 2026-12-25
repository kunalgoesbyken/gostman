import { findMethod } from './grpc'
import { GRPC_STREAM_TEXT as TEXT } from './grpcText'
import { prepareOutgoing } from '../run/execution'
import { confirmProtected } from '../run/protectedGuard'
import { UNRESOLVED_TEXT } from '../response/unresolvedText'
import { errorBodyOf, messageOf } from '../response/responseError'
import { ENTRY_ERROR, ENTRY_INFO, ENTRY_RECEIVED, ENTRY_SENT, ENTRY_WARNING, createSessionLog, textEntry } from '../realtime/sessionLog'
import { useAppStore, variableTextFor } from '../../store/appStore'
import { SECOND_MS } from '../time'

export const STREAM_IDLE = 'idle'
export const STREAM_OPENING = 'opening'
export const STREAM_OPEN = 'open'
export const STREAM_HALF_CLOSED = 'halfClosed'

const EVENT_OPEN = 'open'
const EVENT_SENT = 'sent'
const EVENT_MESSAGE = 'message'
const EVENT_HEADERS = 'headers'
const EVENT_HALF_CLOSED = 'halfClosed'
const EVENT_ERROR = 'error'
const EVENT_END = 'end'

const REASON_CANCELLED = 'cancelled'
const REASON_MAX_DURATION = 'maxDuration'
const REASON_MAX_EVENTS = 'maxEvents'
const REASON_MAX_BYTES = 'maxBytes'
const CANCELLED_ERROR = 'cancelled'
const STATUS_OK = 0

const app = () => useAppStore.getState()

const streamLog = createSessionLog({ status: STREAM_IDLE, method: '', headers: [], trailers: [], outcome: null })

export const useGrpcStreamStore = streamLog.useStore

export const selectGrpcStream = streamLog.select

export const isStreamingMethod = (method) => Boolean(method) && (method.clientStreaming || method.serverStreaming)

const { sessionOf, patch, log } = streamLog
const links = new Map()
const outgoing = new Map()
let sequence = 0

const info = (event, text) => ({ kind: ENTRY_INFO, text, time: event.at })

const statusLine = (outcome) => `${outcome.code} ${outcome.name}`

function limitNote(outcome, limitMs) {
  if (outcome.reason === REASON_MAX_DURATION) return TEXT.timeLimit(limitMs / SECOND_MS)
  if (outcome.reason === REASON_MAX_EVENTS) return TEXT.messageLimit(outcome.messages)
  return outcome.reason === REASON_MAX_BYTES ? TEXT.byteLimit : ''
}

function endEntries(event, limitMs) {
  const { outcome } = event
  const finished = outcome.message ? TEXT.finishedWith(statusLine(outcome), outcome.message) : TEXT.finished(statusLine(outcome))
  const ordinary = outcome.code === STATUS_OK || outcome.reason === REASON_CANCELLED
  const entries = [{ kind: ordinary ? ENTRY_INFO : ENTRY_ERROR, text: outcome.reason === REASON_CANCELLED ? TEXT.cancelled : finished, time: event.at }]
  const note = limitNote(outcome, limitMs)
  return note ? [...entries, info(event, note)] : entries
}

const unresolvedEntry = (event) => ({
  kind: ENTRY_WARNING,
  time: event.at,
  text: `${UNRESOLVED_TEXT.sentAsWritten(event.unresolved.length)} ${event.unresolved.map(UNRESOLVED_TEXT.placeholder).join(', ')}`,
})

const messageEntry = (kind, event) => ({ ...textEntry(kind, event.text), label: TEXT.messageNumber(event.index), time: event.at })

function release(tabId, backend) {
  const link = links.get(tabId)
  links.delete(tabId)
  outgoing.delete(tabId)
  if (link) backend.cancel(link.id)
}

export function createGrpcStreamActions(backend) {
  const isSupported = Boolean(backend.openGrpcStream)

  function apply(tabId, link, event) {
    const handlers = {
      [EVENT_OPEN]: () => {
        link.limitMs = event.limitMs
        patch(tabId, () => ({ status: STREAM_OPEN }))
        log(tabId, info(event, TEXT.opened(sessionOf(tabId).method, event.limitMs / SECOND_MS)))
        if (event.unresolved?.length > 0) log(tabId, unresolvedEntry(event))
      },
      [EVENT_SENT]: () => {
        log(tabId, messageEntry(ENTRY_SENT, event))
        if (event.unresolved?.length > 0) log(tabId, unresolvedEntry(event))
      },
      [EVENT_MESSAGE]: () => log(tabId, messageEntry(ENTRY_RECEIVED, event)),
      [EVENT_HEADERS]: () => patch(tabId, () => ({ headers: event.headers })),
      [EVENT_HALF_CLOSED]: () => {
        patch(tabId, () => ({ status: STREAM_HALF_CLOSED }))
        log(tabId, info(event, TEXT.doneSending))
      },
      [EVENT_ERROR]: () => log(tabId, { kind: ENTRY_ERROR, text: event.text, time: event.at }),
      [EVENT_END]: () => {
        link.ended = true
        patch(tabId, () => ({ status: STREAM_IDLE, trailers: event.trailers ?? [], outcome: event.outcome }))
        endEntries(event, link.limitMs).forEach((entry) => log(tabId, entry))
      },
    }
    handlers[event.kind]?.()
  }

  function receive(tabId, link, events) {
    if (links.get(tabId) === link) events.forEach((event) => apply(tabId, link, event))
  }

  function settle(tabId, link, response) {
    if (links.get(tabId) !== link) return
    links.delete(tabId)
    outgoing.delete(tabId)
    if (link.ended) return
    patch(tabId, () => ({ status: STREAM_IDLE }))
    log(tabId, response.error === CANCELLED_ERROR ? { kind: ENTRY_INFO, text: TEXT.cancelled } : { kind: ENTRY_ERROR, text: TEXT.couldNotOpen(errorBodyOf(response)) })
  }

  const fail = (tabId, link, message) => {
    if (links.get(tabId) !== link) return
    links.delete(tabId)
    patch(tabId, () => ({ status: STREAM_IDLE }))
    log(tabId, { kind: ENTRY_ERROR, text: TEXT.couldNotOpen(message) })
  }

  function persistToken(tab, auth) {
    if (auth.oauth2 !== tab.request.auth.oauth2) app().updateTabRequest(tab.id, { auth: { ...tab.request.auth, oauth2: auth.oauth2 } })
  }

  async function open(tabId) {
    const tab = app().tabs.find((candidate) => candidate.id === tabId)
    if (!tab || !isSupported || sessionOf(tabId).status !== STREAM_IDLE) return
    const method = findMethod(tab.grpcSchema?.services ?? [], tab.request.grpcMethod)
    if (!isStreamingMethod(method)) {
      log(tabId, { kind: ENTRY_ERROR, text: TEXT.notStreaming })
      return
    }
    if (!(await confirmProtected([tab.request])) || sessionOf(tabId).status !== STREAM_IDLE) return
    sequence += 1
    const link = { id: `grpc-live-${sequence}`, ended: false, limitMs: 0, requested: false, referenced: {} }
    links.set(tabId, link)
    patch(tabId, () => ({ status: STREAM_OPENING, method: method.fullName, headers: [], trailers: [], outcome: null }))
    const prepared = await prepareOutgoing(backend, app, tab.request)
    if (links.get(tabId) !== link) return
    if (prepared.error) {
      fail(tabId, link, prepared.error)
      return
    }
    persistToken(tab, prepared.auth)
    link.referenced = prepared.referenced
    link.requested = true
    backend.openGrpcStream(link.id, prepared.request, prepared.variables, (events) => receive(tabId, link, events))
      .then((response) => settle(tabId, link, response))
  }

  function send(tabId) {
    const link = links.get(tabId)
    const tab = app().tabs.find((candidate) => candidate.id === tabId)
    if (!link || !tab || sessionOf(tabId).status !== STREAM_OPEN) return
    const variables = variableTextFor(app(), tab.request, link.referenced)
    const previous = outgoing.get(tabId) || Promise.resolve()
    outgoing.set(tabId, previous
      .then(() => backend.sendGrpcMessage(link.id, tab.request.grpcMessage, variables))
      .catch((error) => log(tabId, { kind: ENTRY_ERROR, text: messageOf(error) })))
  }

  function endStream(tabId) {
    const link = links.get(tabId)
    if (!link || sessionOf(tabId).status !== STREAM_OPEN) return
    const previous = outgoing.get(tabId) || Promise.resolve()
    outgoing.set(tabId, previous
      .then(() => backend.endGrpcStream(link.id))
      .catch((error) => log(tabId, { kind: ENTRY_ERROR, text: messageOf(error) })))
  }

  function cancel(tabId) {
    const link = links.get(tabId)
    if (!link) return
    if (sessionOf(tabId).status === STREAM_OPENING && !link.requested) {
      links.delete(tabId)
      patch(tabId, () => ({ status: STREAM_IDLE }))
      return
    }
    backend.cancel(link.id)
  }

  const watch = () => useAppStore.subscribe((state, previous) => {
    if (state.tabs === previous.tabs) return
    const openTabIds = new Set(state.tabs.map((tab) => tab.id))
    Object.keys(useGrpcStreamStore.getState().sessions)
      .filter((tabId) => !openTabIds.has(tabId))
      .forEach((tabId) => {
        release(tabId, backend)
        streamLog.drop(tabId)
      })
  })

  return { isSupported, watch, open, send, endStream, cancel, clearLog: streamLog.clear }
}
