import { lookup } from '../dataUtils'
import { graphqlProtocol } from './graphqlSocket'
import { mqttProtocol } from './mqtt'
import { signalRProtocol } from './signalr'
import { socketIoProtocol } from './socketIo'
import { isTcpURL } from './socketUrl'
import { GRAPHQL_METHOD } from '../request/request'

const websocketProtocol = {
  createSession: (channel) => ({
    onFrame: (frame) => channel.frame(frame),
    compose({ body }) {
      channel.sendText(body)
      return { text: body }
    },
  }),
}

const SELECTABLE = {
  '': websocketProtocol,
  socketio: socketIoProtocol,
  mqtt: mqttProtocol,
  signalr: signalRProtocol,
}

export const usesGraphQL = (request) => request.method === GRAPHQL_METHOD

export function protocolOf(request) {
  if (usesGraphQL(request)) return graphqlProtocol
  if (isTcpURL(request.url)) return mqttProtocol
  return lookup(SELECTABLE, request.socketProtocol || '') || websocketProtocol
}
