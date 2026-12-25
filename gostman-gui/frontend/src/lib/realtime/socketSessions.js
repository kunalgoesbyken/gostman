import { parseVariableMap, placeholderNames, substitutePlaceholders } from '../variables/placeholders'
import { isSentRow, parseRows } from '../request/rows'
import { withInheritance } from '../request/inheritance'
import { isTcpURL, toHttpURL, toSocketURL } from './socketUrl'
import { SOCKET_SESSIONS_TEXT as TEXT } from './socketSessionsText'
import { SOCKET_TEXT } from './socketText'
import { UNRESOLVED_TEXT } from '../response/unresolvedText'
import { selectActiveVariables, useAppStore } from '../../store/appStore'
import { messageOf } from '../response/responseError'
import { localizedText } from '../data/localized'
import { hasProxySetting, isProxyNotable, socketRoute } from '../proxy/proxy'
import { confirmProtected } from '../run/protectedGuard'
import { ENTRY_ERROR, ENTRY_INFO, ENTRY_RECEIVED, ENTRY_SENT, ENTRY_WARNING, binaryEntry, createSessionLog, textEntry } from './sessionLog'
import { SECOND_MS } from '../time'

export { isSocketAddress } from './socketUrl'

export const SOCKET_IDLE = 'idle'
export const SOCKET_CONNECTING = 'connecting'
export const SOCKET_OPEN = 'open'
export const SOCKET_WAITING = 'waiting'

export const SOCKET_PANEL = 'websocket'

const SUBPROTOCOL_HEADER = 'Sec-WebSocket-Protocol'
const DYNAMIC_PREFIX = '$'
const RECONNECT_DELAY_MS = 3000

const socketLog = createSessionLog({ status: SOCKET_IDLE, autoReconnect: false, draft: '', draftTarget: '', filter: '', unsentHeaders: null, proxy: null })

export const useSocketStore = socketLog.useStore

export const selectSession = socketLog.select

const { sessionOf, patch: patchSession, log } = socketLog
const links = new Map()
const retryTimers = new Map()
const outgoing = new Map()

const setStatus = (tabId, status) => patchSession(tabId, () => ({ status }))

const unresolvedEntry = (names) => ({
  kind: ENTRY_WARNING,
  text: `${UNRESOLVED_TEXT.sentAsWritten(names.length)} ${names.map(UNRESOLVED_TEXT.placeholder).join(', ')}`,
})

const leftoverNames = (texts) => [...new Set(texts.flatMap(placeholderNames))]
  .filter((name) => !name.startsWith(DYNAMIC_PREFIX))

const frameEntry = (frame) => (frame.bytes ? binaryEntry(frame.bytes) : textEntry(ENTRY_RECEIVED, frame.text))

export function resolveSocketTarget(request, variablesJSON) {
  const variables = parseVariableMap(variablesJSON)
  if (!variables) return { error: TEXT.invalidVariables }
  const substitute = (text) => substitutePlaceholders(text, variables)
  const address = substitute(request.url)
  const unknownNames = placeholderNames(address)
  if (unknownNames.length > 0) return { error: TEXT.undefinedVariables(unknownNames) }
  const url = toSocketURL(address)
  if (!url) return { error: TEXT.invalidAddress }
  const headers = parseRows(request.headers)
    .filter(isSentRow)
    .map(({ key, value }) => [substitute(key), substitute(value)])
  return { url, headers, substitute }
}

function release(tabId) {
  clearTimeout(retryTimers.get(tabId))
  retryTimers.delete(tabId)
  const link = links.get(tabId)
  links.delete(tabId)
  link?.session?.stop?.()
  link?.abort?.()
  link?.transport?.close()
}

function dispose(tabId) {
  release(tabId)
  outgoing.delete(tabId)
  socketLog.drop(tabId)
}

useAppStore.subscribe((state, previous) => {
  if (state.tabs === previous.tabs) return
  const openTabIds = new Set(state.tabs.map((tab) => tab.id))
  Object.keys(useSocketStore.getState().sessions)
    .filter((tabId) => !openTabIds.has(tabId))
    .forEach(dispose)
})

function warnUnresolved(tabId, names) {
  if (names.length > 0) log(tabId, unresolvedEntry(names))
}

function unresolvedInSent(setup, unsentHeaderNames) {
  const unsent = new Set(unsentHeaderNames)
  const sentTexts = setup.headers.filter(([name]) => !unsent.has(name)).flat()
  const sentNames = new Set([setup.url, ...sentTexts].flatMap(placeholderNames))
  return (setup.context.prepared.unresolved || []).filter((name) => sentNames.has(name))
}

export function createSocketActions(backend) {
  const unsentHeaders = (url, typed, sent = typed) => (isTcpURL(url) ? typed.map(([name]) => name) : backend.unsentSocketHeaders(sent))

  function handleLoss(tabId, entry) {
    links.delete(tabId)
    log(tabId, entry)
    if (!sessionOf(tabId).autoReconnect) {
      setStatus(tabId, SOCKET_IDLE)
      return
    }
    setStatus(tabId, SOCKET_WAITING)
    log(tabId, { kind: ENTRY_INFO, text: TEXT.reconnecting(RECONNECT_DELAY_MS / SECOND_MS) })
    retryTimers.set(tabId, setTimeout(() => connect(tabId), RECONNECT_DELAY_MS))
  }

  function createChannel(tabId, link, isCurrent) {
    const failed = (error) => {
      if (isCurrent()) log(tabId, { kind: ENTRY_ERROR, text: TEXT.couldNotSend(messageOf(error)) })
    }
    const deliver = (write) => {
      link.ready.then(write).catch(failed)
    }
    return {
      sendText: (text) => deliver(() => link.transport.send(text)),
      sendBytes: (bytes) => deliver(() => link.transport.sendBytes(bytes)),
      frame: (frame) => log(tabId, frameEntry(frame)),
      received: (text, label) => log(tabId, { ...textEntry(ENTRY_RECEIVED, text), label }),
      info: (text) => log(tabId, { kind: ENTRY_INFO, text }),
      error: (text) => log(tabId, { kind: ENTRY_ERROR, text }),
    }
  }

  const socketAddress = async (protocol, target, request, effective, variables) => {
    if (protocol.resolveAddress) return protocol.resolveAddress(target.url, { request: effective, variables, send: backend.send })
    return protocol.address ? protocol.address(target.url, request, target.substitute) : target.url
  }

  async function prepareSession(request, target) {
    const state = useAppStore.getState()
    const effective = withInheritance(state, { ...request, url: toHttpURL(target.url) })
    const prepared = await backend.prepare(effective, selectActiveVariables(state))
    const preparedHeaders = prepared.headers || []
    const { protocolOf } = await import('./protocols')
    const protocol = protocolOf({ ...request, url: target.url })
    const isTcp = isTcpURL(target.url)
    const headers = isTcp ? [] : preparedHeaders.map(({ key, value }) => [key, value])
    return {
      protocol,
      route: socketRoute(effective, selectActiveVariables(state)),
      proxyIgnored: !backend.proxiesSockets && hasProxySetting(effective),
      url: await socketAddress(protocol, target, request, effective, selectActiveVariables(state)),
      headers: protocol.subprotocol && !isTcp ? [...headers, [SUBPROTOCOL_HEADER, protocol.subprotocol]] : headers,
      context: { url: target.url, request: effective, prepared: { ...prepared, headers: preparedHeaders }, substitute: target.substitute },
    }
  }

  function noteProxy(tabId, decision) {
    patchSession(tabId, () => ({ proxy: decision ?? null }))
    if (isProxyNotable(decision)) log(tabId, { kind: decision.withheld ? ENTRY_WARNING : ENTRY_INFO, text: TEXT.proxyUsed(localizedText(decision.localized, decision.text)) })
  }

  async function dial(tabId, target, request) {
    const link = {}
    const dialing = new AbortController()
    link.abort = () => dialing.abort()
    let markReady
    link.ready = new Promise((resolve) => {
      markReady = resolve
    })
    const isCurrent = () => links.get(tabId) === link
    const whileCurrent = (handle) => (...args) => {
      if (isCurrent()) handle(...args)
    }
    const handlers = {
      onOpen: whileCurrent(() => {
        setStatus(tabId, SOCKET_OPEN)
        log(tabId, { kind: ENTRY_INFO, text: TEXT.connected })
        link.session.onOpen?.()
      }),
      onMessage: whileCurrent((frame) => link.session.onFrame(frame)),
      onDropped: whileCurrent((count) => socketLog.addDropped(tabId, count)),
      onProxy: whileCurrent((decision) => noteProxy(tabId, decision)),
      onError: whileCurrent((detail) => log(tabId, { kind: ENTRY_ERROR, text: detail })),
      onClose: whileCurrent((detail) => {
        link.session.stop?.()
        handleLoss(tabId, { kind: ENTRY_INFO, text: detail })
      }),
    }
    links.set(tabId, link)
    try {
      const setup = await prepareSession(request, target)
      const unsent = unsentHeaders(target.url, target.headers, setup.headers)
      patchSession(tabId, () => ({ unsentHeaders: unsent }))
      if (unsent.length > 0) log(tabId, { kind: ENTRY_WARNING, text: isTcpURL(target.url) ? SOCKET_TEXT.unsentTcpHeaders(unsent) : TEXT.headersNotSent(unsent) })
      warnUnresolved(tabId, unresolvedInSent(setup, unsent))
      if (setup.proxyIgnored) log(tabId, { kind: ENTRY_WARNING, text: TEXT.proxyUnavailable })
      link.session = setup.protocol.createSession(createChannel(tabId, link, isCurrent), setup.context)
      const transport = await backend.openSocket(setup.url, setup.headers, handlers, setup.route, dialing.signal)
      if (!isCurrent()) {
        transport.close()
        return
      }
      link.transport = transport
      markReady()
    } catch (error) {
      if (isCurrent()) handleLoss(tabId, { kind: ENTRY_ERROR, text: TEXT.couldNotConnect(messageOf(error)) })
    }
  }

  async function connect(tabId) {
    const state = useAppStore.getState()
    const tab = state.tabs.find((candidate) => candidate.id === tabId)
    if (!tab) return
    release(tabId)
    const target = resolveSocketTarget(tab.request, selectActiveVariables(state))
    if (target.error) {
      setStatus(tabId, SOCKET_IDLE)
      log(tabId, { kind: ENTRY_ERROR, text: target.error })
      return
    }
    state.pinTab(tabId)
    patchSession(tabId, () => ({ status: SOCKET_CONNECTING, unsentHeaders: null, proxy: null }))
    log(tabId, { kind: ENTRY_INFO, text: TEXT.connecting(target.url) })
    await dial(tabId, target, tab.request)
  }

  function disconnect(tabId) {
    const wasActive = sessionOf(tabId).status !== SOCKET_IDLE
    release(tabId)
    setStatus(tabId, SOCKET_IDLE)
    if (wasActive) log(tabId, { kind: ENTRY_INFO, text: TEXT.disconnected })
  }

  function openSession(tabId) {
    const session = links.get(tabId)?.session
    return session && sessionOf(tabId).status === SOCKET_OPEN ? session : null
  }

  function withOpenSession(tabId, use) {
    const session = openSession(tabId)
    if (!session) return
    try {
      use(session)
    } catch (error) {
      log(tabId, { kind: ENTRY_ERROR, text: messageOf(error) })
    }
  }

  async function filledTexts(texts) {
    if (!texts.some((text) => placeholderNames(text).length > 0)) return texts
    return backend.expand(texts, selectActiveVariables(useAppStore.getState()))
  }

  async function deliver(tabId, message) {
    try {
      const [body, target] = await filledTexts([message.body, message.target])
      const session = openSession(tabId)
      if (!session) throw new Error(TEXT.notConnected)
      const sent = session.compose({ body, target })
      log(tabId, { ...textEntry(ENTRY_SENT, sent.text), label: sent.label })
      warnUnresolved(tabId, leftoverNames([body, target]))
    } catch (error) {
      log(tabId, { kind: ENTRY_ERROR, text: messageOf(error) })
      patchSession(tabId, (session) => (session.draft === '' ? { draft: message.body } : {}))
    }
  }

  function sendMessage(tabId) {
    const { draft, draftTarget } = sessionOf(tabId)
    if (draft === '' && draftTarget.trim() === '') return
    if (!openSession(tabId)) return
    patchSession(tabId, () => ({ draft: '' }))
    const previous = outgoing.get(tabId) || Promise.resolve()
    outgoing.set(tabId, previous.then(() => deliver(tabId, { body: draft, target: draftTarget })))
  }

  const subscribe = (tabId) => withOpenSession(tabId, (session) => session.subscribe(sessionOf(tabId).filter))

  function setAutoReconnect(tabId, autoReconnect) {
    patchSession(tabId, () => ({ autoReconnect }))
    if (!autoReconnect && sessionOf(tabId).status === SOCKET_WAITING) disconnect(tabId)
  }

  async function connectConfirmed(tabId) {
    const tab = useAppStore.getState().tabs.find((candidate) => candidate.id === tabId)
    if (tab && (await confirmProtected([tab.request]))) connect(tabId)
  }

  function openFromAddressBar(tabId) {
    useAppStore.getState().setRequestPanel(SOCKET_PANEL)
    if (sessionOf(tabId).status === SOCKET_IDLE) connectConfirmed(tabId)
  }

  return {
    connect: connectConfirmed,
    disconnect,
    sendMessage,
    clearLog: socketLog.clear,
    openFromAddressBar,
    subscribe,
    setDraft: (tabId, draft) => patchSession(tabId, () => ({ draft })),
    setDraftTarget: (tabId, draftTarget) => patchSession(tabId, () => ({ draftTarget })),
    setFilter: (tabId, filter) => patchSession(tabId, () => ({ filter })),
    loadMessage: (tabId, message) => patchSession(tabId, () => ({ draft: message.body, draftTarget: message.target })),
    setAutoReconnect,
    unsentHeaders,
  }
}
