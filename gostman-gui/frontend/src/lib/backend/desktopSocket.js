import { WSClose, WSConnect, WSSend, WSSendBinary } from '../../../wailsjs/go/live/Sockets'
import { CancelRequest } from '../../../wailsjs/go/requests/Requests'
import { EventsOn } from '../../../wailsjs/runtime/runtime'
import { base64ToBytes, bytesToBase64 } from '../base64'

const MESSAGE_EVENT = 'ws:message'
const STATE_EVENT = 'ws:state'
const STATE_ERROR = 'error'
const STATE_CLOSED = 'closed'

const receivers = new Map()
const dialBuffers = new Set()
let isSubscribed = false

const toFrame = (frame) => (frame.binary ? { bytes: base64ToBytes(frame.data) } : { text: frame.data })

function route(eventName, event) {
  const receive = receivers.get(event?.connectionId)
  if (receive) {
    receive(eventName, event)
    return
  }
  dialBuffers.forEach((buffer) => buffer.push([eventName, event]))
}

function subscribe() {
  if (isSubscribed) return
  isSubscribed = true
  EventsOn(MESSAGE_EVENT, (event) => route(MESSAGE_EVENT, event))
  EventsOn(STATE_EVENT, (event) => route(STATE_EVENT, event))
}

async function dial(url, headers, route, signal) {
  const earlyEvents = []
  const dialId = crypto.randomUUID()
  const cancel = () => CancelRequest(dialId)
  dialBuffers.add(earlyEvents)
  signal?.addEventListener('abort', cancel, { once: true })
  if (signal?.aborted) cancel()
  try {
    const { connectionId, proxy } = await WSConnect(dialId, url, JSON.stringify(Object.fromEntries(headers)), route)
    return { connectionId, proxy, earlyEvents }
  } finally {
    signal?.removeEventListener('abort', cancel)
    dialBuffers.delete(earlyEvents)
  }
}

export async function openDesktopSocket(url, headers, handlers, route, signal) {
  subscribe()
  const { connectionId, proxy, earlyEvents } = await dial(url, headers, route, signal)

  const receive = (eventName, event) => {
    if (eventName === MESSAGE_EVENT) {
      if (event.dropped) handlers.onDropped(event.dropped)
      event.frames.forEach((frame) => handlers.onMessage(toFrame(frame)))
      return
    }
    if (event.state === STATE_ERROR) handlers.onError(event.detail)
    if (event.state !== STATE_CLOSED) return
    receivers.delete(connectionId)
    handlers.onClose(event.detail)
  }

  receivers.set(connectionId, receive)
  handlers.onProxy?.(proxy)
  handlers.onOpen()
  earlyEvents
    .filter(([, event]) => event?.connectionId === connectionId)
    .forEach(([eventName, event]) => receive(eventName, event))

  return {
    send: (text) => WSSend(connectionId, text),
    sendBytes: (bytes) => WSSendBinary(connectionId, bytesToBase64(bytes)),
    close: () => WSClose(connectionId),
  }
}
