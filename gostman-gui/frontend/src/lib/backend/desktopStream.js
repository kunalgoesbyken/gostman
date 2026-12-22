import { SendRequestLive, StreamRequest } from '../../../wailsjs/go/main/App'
import { EventsOn } from '../../../wailsjs/runtime/runtime'

const STREAM_EVENT = 'sse:messages'
const LIVE_EVENT = 'response:live'

const subscribed = new Set()

function subscribe(event, listeners) {
  if (subscribed.has(event)) return
  subscribed.add(event)
  EventsOn(event, (batch) => listeners.get(batch.streamId)?.(batch.messages))
}

async function listenWhile(event, listeners, streamId, onMessages, run) {
  subscribe(event, listeners)
  listeners.set(streamId, onMessages)
  try {
    return await run()
  } finally {
    listeners.delete(streamId)
  }
}

const streamListeners = new Map()
const liveListeners = new Map()

export const openDesktopStream = (streamId, request, onMessages) => (
  listenWhile(STREAM_EVENT, streamListeners, streamId, onMessages, () => StreamRequest(streamId, request))
)

export const sendDesktopLive = (sendId, request, onMessages) => (
  listenWhile(LIVE_EVENT, liveListeners, sendId, onMessages, () => SendRequestLive(sendId, request))
)
