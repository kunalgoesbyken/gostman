import { EndGrpcStream, SendGrpcMessage, StreamGrpc } from '../../../wailsjs/go/main/App'
import { EventsOn } from '../../../wailsjs/runtime/runtime'
import { toGrpcCall } from '../grpc/grpc'
import { failureResponse } from '../response/response'
import { messageOf } from '../response/responseError'

const STREAM_EVENT = 'grpc:events'
const NETWORK_ERROR = 'network'

const listeners = new Map()
let isSubscribed = false

function subscribe() {
  if (isSubscribed) return
  isSubscribed = true
  EventsOn(STREAM_EVENT, (batch) => listeners.get(batch.streamId)?.(batch.events))
}

export async function openDesktopGrpcStream(streamId, request, variables, onEvents) {
  subscribe()
  listeners.set(streamId, onEvents)
  try {
    return await StreamGrpc(streamId, toGrpcCall(request, variables))
  } catch (error) {
    return failureResponse(NETWORK_ERROR, messageOf(error))
  } finally {
    listeners.delete(streamId)
  }
}

export const sendDesktopGrpcMessage = (streamId, message, variables) => SendGrpcMessage(streamId, message, variables)

export const endDesktopGrpcStream = (streamId) => EndGrpcStream(streamId)
