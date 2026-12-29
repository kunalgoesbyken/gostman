import { BLOCKED_ERROR, CANCELLED_ERROR } from './responseError'
export const REASON_UNKNOWN = 'unknown'
const REASON_TIMEOUT = 'timeout'
const REASON_CONNECTION = 'connection'
const REASON_DNS = 'dns'
const REASON_TLS = 'tls'
const REASON_CANCELLED = 'cancelled'
const REASON_BLOCKED = 'blocked'
const REASON_OTHER = 'other'
export const REASONS = [REASON_TIMEOUT, REASON_CONNECTION, REASON_DNS, REASON_TLS, REASON_CANCELLED, REASON_BLOCKED, REASON_OTHER]
export const REASON_NAMES = [...REASONS, REASON_UNKNOWN]
export const ALL_REASONS = new Set(REASON_NAMES)

const NETWORK_NAMESPACE = 'engineMessages.network.'

const BY_ERROR = new Map([
  ['timeout', REASON_TIMEOUT],
  [CANCELLED_ERROR, REASON_CANCELLED],
  [BLOCKED_ERROR, REASON_BLOCKED],
])

const BY_NETWORK_MESSAGE = new Map([
  ['hostNotFound', REASON_DNS],
  ['hostNotFoundRelayed', REASON_DNS],
  ['untrustedAuthority', REASON_TLS],
  ['untrustedAuthorityRelayed', REASON_TLS],
  ['handshakeCertificate', REASON_TLS],
  ['handshake', REASON_TLS],
  ['hostMismatch', REASON_TLS],
  ['certificateExpired', REASON_TLS],
  ['certificateExpiredRelayed', REASON_TLS],
  ['plainHttp', REASON_TLS],
  ['proxyConnect', REASON_CONNECTION],
  ['proxyConnectSettings', REASON_CONNECTION],
  ['dial', REASON_CONNECTION],
  ['dialServer', REASON_CONNECTION],
].map(([key, reason]) => [NETWORK_NAMESPACE + key, reason]))

export function noResponseReason(response) {
  return BY_ERROR.get(response?.error) ?? BY_NETWORK_MESSAGE.get(response?.localized?.code) ?? REASON_OTHER
}
