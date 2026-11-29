import english from '../../../../../locales/en/webBackend.json'
import { messages } from '../i18n/core'

const HTTP_TOO_MANY_REQUESTS = 429
const HTTP_BAD_GATEWAY = 502
const HTTP_GATEWAY_TIMEOUT = 504

const STATUS_MESSAGES = new Map([
  [HTTP_TOO_MANY_REQUESTS, 'webBackend.relayBusy'],
  [HTTP_BAD_GATEWAY, 'webBackend.relayTimedOut'],
  [HTTP_GATEWAY_TIMEOUT, 'webBackend.relayTimedOut'],
])

const text = messages('webBackend', english, (t) => ({
  webBackend: {
    relayStatus: (status) => t(STATUS_MESSAGES.get(status) ?? 'webBackend.proxyAnswered', { status }),
  },
}))

export const WEB_BACKEND_TEXT = text.webBackend
