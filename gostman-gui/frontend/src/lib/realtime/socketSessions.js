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
import { onLeaveWorkspace } from '../storage/leaveWorkspace'
import { isInWorkspace, sessionKeyOf, tabIdOf } from '../storage/sessionKey'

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

const setStatus = (key, status) => patchSession(key, () => ({ status }))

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

function release(key) {
  clearTimeout(retryTimers.get(key))
  retryTimers.delete(key)
  const link = links.get(key)
  links.delete(key)
  link?.session?.stop?.()
  link?.abort?.()
  link?.transport?.close()
}

function dispose(key) {
  release(key)
  outgoing.delete(key)
  socketLog.drop(key)
}

useAppStore.subscribe((state, previous) => {
  if (state.tabs === previous.tabs) return
  const openTabIds = new Set(state.tabs.map((tab) => tab.id))
  Object.keys(useSocketStore.getState().sessions)
    .filter((key) => isInWorkspace(key) && !openTabIds.has(tabIdOf(key)))
    .forEach(dispose)
})

const stopAll = () => new Set([...links.keys(), ...retryTimers.keys()]).forEach(release)

const clearAll = () => Object.keys(useSocketStore.getState().sessions).forEach(dispose)

function warnUnresolved(key, names) {
  if (names.length > 0) log(key, unresolvedEntry(names))
}

function unresolvedInSent(setup, unsentHeaderNames) {
  const unsent = new Set(unsentHeaderNames)
  const sentTexts = setup.headers.filter(([name]) => !unsent.has(name)).flat()
  const sentNames = new Set([setup.url, ...sentTexts].flatMap(placeholderNames))
  return (setup.context.prepared.unresolved || []).filter((name) => sentNames.has(name))
}

export function createSocketActions(backend) {
  const unsentHeaders = (url, typed, sent = typed) => (isTcpURL(url) ? typed.map(([name]) => name) : backend.unsentSocketHeaders(sent))

  function handleLoss(key, entry) {
    links.delete(key)
    log(key, entry)
    if (!sessionOf(key).autoReconnect) {
      setStatus(key, SOCKET_IDLE)
      return
    }
    setStatus(key, SOCKET_WAITING)
    log(key, { kind: ENTRY_INFO, text: TEXT.reconnecting(RECONNECT_DELAY_MS / SECOND_MS) })
    retryTimers.set(key, setTimeout(() => connect(key), RECONNECT_DELAY_MS))
  }

  function createChannel(key, link, isCurrent) {
    const failed = (error) => {
      if (isCurrent()) log(key, { kind: ENTRY_ERROR, text: TEXT.couldNotSend(messageOf(error)) })
    }
    const deliver = (write) => {
      link.ready.then(write).catch(failed)
    }
    return {
      sendText: (text) => deliver(() => link.transport.send(text)),
      sendBytes: (bytes) => deliver(() => link.transport.sendBytes(bytes)),
      frame: (frame) => log(key, frameEntry(frame)),
      received: (text, label) => log(key, { ...textEntry(ENTRY_RECEIVED, text), label }),
      info: (text) => log(key, { kind: ENTRY_INFO, text }),
      error: (text) => log(key, { kind: ENTRY_ERROR, text }),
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

  function noteProxy(key, decision) {
    patchSession(key, () => ({ proxy: decision ?? null }))
    if (isProxyNotable(decision)) log(key, { kind: decision.withheld ? ENTRY_WARNING : ENTRY_INFO, text: TEXT.proxyUsed(localizedText(decision.localized, decision.text)) })
  }

  async function dial(key, target, request) {
    const link = {}
    const dialing = new AbortController()
    link.abort = () => dialing.abort()
    let markReady
    link.ready = new Promise((resolve) => {
      markReady = resolve
    })
    const isCurrent = () => links.get(key) === link
    const whileCurrent = (handle) => (...args) => {
      if (isCurrent()) handle(...args)
    }
    const handlers = {
      onOpen: whileCurrent(() => {
        setStatus(key, SOCKET_OPEN)
        log(key, { kind: ENTRY_INFO, text: TEXT.connected })
        link.session.onOpen?.()
      }),
      onMessage: whileCurrent((frame) => link.session.onFrame(frame)),
      onDropped: whileCurrent((count) => socketLog.addDropped(key, count)),
      onProxy: whileCurrent((decision) => noteProxy(key, decision)),
      onError: whileCurrent((detail) => log(key, { kind: ENTRY_ERROR, text: detail })),
      onClose: whileCurrent((detail) => {
        link.session.stop?.()
        handleLoss(key, { kind: ENTRY_INFO, text: detail })
      }),
    }
    links.set(key, link)
    try {
      const setup = await prepareSession(request, target)
      if (!isCurrent()) return
      const unsent = unsentHeaders(target.url, target.headers, setup.headers)
      patchSession(key, () => ({ unsentHeaders: unsent }))
      if (unsent.length > 0) log(key, { kind: ENTRY_WARNING, text: isTcpURL(target.url) ? SOCKET_TEXT.unsentTcpHeaders(unsent) : TEXT.headersNotSent(unsent) })
      warnUnresolved(key, unresolvedInSent(setup, unsent))
      if (setup.proxyIgnored) log(key, { kind: ENTRY_WARNING, text: TEXT.proxyUnavailable })
      link.session = setup.protocol.createSession(createChannel(key, link, isCurrent), setup.context)
      const transport = await backend.openSocket(setup.url, setup.headers, handlers, setup.route, dialing.signal)
      if (!isCurrent()) {
        transport.close()
        return
      }
      link.transport = transport
      markReady()
    } catch (error) {
      if (isCurrent()) handleLoss(key, { kind: ENTRY_ERROR, text: TEXT.couldNotConnect(messageOf(error)) })
    }
  }

  async function connect(key) {
    if (!isInWorkspace(key)) return
    const state = useAppStore.getState()
    const tabId = tabIdOf(key)
    const tab = state.tabs.find((candidate) => candidate.id === tabId)
    if (!tab) return
    release(key)
    const target = resolveSocketTarget(tab.request, selectActiveVariables(state))
    if (target.error) {
      setStatus(key, SOCKET_IDLE)
      log(key, { kind: ENTRY_ERROR, text: target.error })
      return
    }
    state.pinTab(tabId)
    patchSession(key, () => ({ status: SOCKET_CONNECTING, unsentHeaders: null, proxy: null }))
    log(key, { kind: ENTRY_INFO, text: TEXT.connecting(target.url) })
    await dial(key, target, tab.request)
  }

  function disconnect(key) {
    const wasActive = sessionOf(key).status !== SOCKET_IDLE
    release(key)
    setStatus(key, SOCKET_IDLE)
    if (wasActive) log(key, { kind: ENTRY_INFO, text: TEXT.disconnected })
  }

  function openSession(key) {
    const session = links.get(key)?.session
    return session && sessionOf(key).status === SOCKET_OPEN ? session : null
  }

  function withOpenSession(key, use) {
    const session = openSession(key)
    if (!session) return
    try {
      use(session)
    } catch (error) {
      log(key, { kind: ENTRY_ERROR, text: messageOf(error) })
    }
  }

  async function filledTexts(texts) {
    if (!texts.some((text) => placeholderNames(text).length > 0)) return texts
    return backend.expand(texts, selectActiveVariables(useAppStore.getState()))
  }

  async function deliver(key, message) {
    try {
      const [body, target] = await filledTexts([message.body, message.target])
      const session = openSession(key)
      if (!session) throw new Error(TEXT.notConnected)
      const sent = session.compose({ body, target })
      log(key, { ...textEntry(ENTRY_SENT, sent.text), label: sent.label })
      warnUnresolved(key, leftoverNames([body, target]))
    } catch (error) {
      log(key, { kind: ENTRY_ERROR, text: messageOf(error) })
      patchSession(key, (session) => (session.draft === '' ? { draft: message.body } : {}))
    }
  }

  function sendMessage(key) {
    const { draft, draftTarget } = sessionOf(key)
    if (draft === '' && draftTarget.trim() === '') return
    if (!openSession(key)) return
    patchSession(key, () => ({ draft: '' }))
    const previous = outgoing.get(key) || Promise.resolve()
    outgoing.set(key, previous.then(() => deliver(key, { body: draft, target: draftTarget })))
  }

  const subscribe = (key) => withOpenSession(key, (session) => session.subscribe(sessionOf(key).filter))

  function setAutoReconnect(key, autoReconnect) {
    patchSession(key, () => ({ autoReconnect }))
    if (!autoReconnect && sessionOf(key).status === SOCKET_WAITING) disconnect(key)
  }

  async function connectConfirmed(tabId) {
    const tab = useAppStore.getState().tabs.find((candidate) => candidate.id === tabId)
    if (tab && (await confirmProtected([tab.request]))) connect(sessionKeyOf(tabId))
  }

  function openFromAddressBar(tabId) {
    useAppStore.getState().setRequestPanel(SOCKET_PANEL)
    if (sessionOf(sessionKeyOf(tabId)).status === SOCKET_IDLE) connectConfirmed(tabId)
  }

  const inTab = (action) => (tabId, ...args) => action(sessionKeyOf(tabId), ...args)

  const watch = () => onLeaveWorkspace({ stop: stopAll, clear: clearAll })

  return {
    connect: connectConfirmed,
    disconnect: inTab(disconnect),
    sendMessage: inTab(sendMessage),
    clearLog: inTab(socketLog.clear),
    openFromAddressBar,
    subscribe: inTab(subscribe),
    setDraft: inTab((key, draft) => patchSession(key, () => ({ draft }))),
    setDraftTarget: inTab((key, draftTarget) => patchSession(key, () => ({ draftTarget }))),
    setFilter: inTab((key, filter) => patchSession(key, () => ({ filter }))),
    loadMessage: inTab((key, message) => patchSession(key, () => ({ draft: message.body, draftTarget: message.target }))),
    setAutoReconnect: inTab(setAutoReconnect),
    unsentHeaders,
    watch,
  }
}
