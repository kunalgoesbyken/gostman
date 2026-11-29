import { ATTACHMENT_TEXT } from '../request/attachmentText'
import { PRIVACY_TEXT } from '../privacyText'
import { NETWORK_ERROR, RELAY_ERROR } from '../response/responseError'
import { RelayError, RelayUnreachableError, currentRelay } from '../storage/relay'
import { isHostedSite } from '../siteLinks'
import { WEB_BACKEND_TEXT } from './webBackendText'

const HTTP_PAYLOAD_TOO_LARGE = 413

const addressOf = (url) => {
  const parsed = new URL(url, window.location.href)
  return parsed.host + parsed.pathname
}

const unreachableRelay = (origin) => {
  const lines = [PRIVACY_TEXT.relayUnreachable(origin)]
  if (!isHostedSite()) lines.push(PRIVACY_TEXT.relayRefusedHint(window.location.origin))
  return new RelayUnreachableError(origin, lines.join(' '))
}

export async function reach(url, init) {
  try {
    return await fetch(url, init)
  } catch (error) {
    if (init.signal?.aborted) throw error
    const relay = currentRelay()
    throw relay.isLocal ? unreachableRelay(relay.origin) : new RelayError(WEB_BACKEND_TEXT.relayOffline(addressOf(url)))
  }
}

export const isTooLarge = (response) => response.status === HTTP_PAYLOAD_TOO_LARGE

export const statusError = (status) => (
  status === HTTP_PAYLOAD_TOO_LARGE ? new Error(ATTACHMENT_TEXT.proxyTooLarge) : new RelayError(WEB_BACKEND_TEXT.relayStatus(status))
)

export const failureKind = (error) => (error instanceof RelayError ? RELAY_ERROR : NETWORK_ERROR)
