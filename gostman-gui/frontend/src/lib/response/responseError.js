import { asSentence } from '../dataUtils'
import { localizedText } from '../data/localized'
import { isHostedSite } from '../siteLinks'
import { RESPONSE_TEXT } from './responseText'

export const NETWORK_ERROR = 'network'
export const BLOCKED_ERROR = 'blocked'
export const TIMEOUT_ERROR = 'timeout'
export const UNAVAILABLE_ERROR = 'unavailable'
export const RELAY_ERROR = 'relay'
export const SIGN_IN_ERROR = 'signin'
export const CANCELLED_ERROR = 'cancelled'

const BLOCKED_NAMESPACE = 'engineMessages.blocked.'
const TIMEOUT_CAPPED_CODE = 'engineMessages.failure.timeoutCapped'
const CERTIFICATE_CODES = [
  'engineMessages.network.untrustedAuthority',
  'engineMessages.network.untrustedAuthorityRelayed',
  'engineMessages.network.hostMismatch',
  'engineMessages.network.certificateExpired',
  'engineMessages.network.certificateExpiredRelayed',
]
const FILES_UNAVAILABLE_CODE = 'engineMessages.files.unavailable'
const ATTACHMENTS_UNAVAILABLE_CODE = 'engineMessages.attachments.unavailable'

const isBlockedMessage = (localized) => typeof localized?.code === 'string' && localized.code.startsWith(BLOCKED_NAMESPACE)

export const isBlocked = (failure) => failure?.error === BLOCKED_ERROR || isBlockedMessage(failure?.localized)

const isUnavailable = (failure) => failure?.error === UNAVAILABLE_ERROR || failure?.kind === UNAVAILABLE_ERROR

export const failureKindOf = (failure) => {
  if (isBlocked(failure)) return BLOCKED_ERROR
  return isUnavailable(failure) ? UNAVAILABLE_ERROR : undefined
}

export const errorBodyOf = (response) => localizedText(response.localized, response.body)

export const incompleteTextOf = (response) => (response.incomplete ? localizedText(response.incomplete.localized, response.incomplete.text) : '')

export const messageOf = (error) => error?.message || String(error)

export const errorMessageOf = (error) => localizedText(error?.localized, messageOf(error))

export const failureText = (error) => asSentence(errorMessageOf(error))

export const failureState = (error) => ({ error: failureText(error), kind: failureKindOf(error) })

export const resultFailure = (result) => Object.assign(new Error(result.error), { localized: result.localized, kind: result.kind })

export const blockedHint = () => (isHostedSite() ? RESPONSE_TEXT.blockedHint : RESPONSE_TEXT.blockedHintSelfHosted)

export const isCertificateFailure = (response) => response.error === NETWORK_ERROR && CERTIFICATE_CODES.includes(response.localized?.code) && (response.timeline?.hops?.length ?? 1) <= 1

export const isCappedTimeout = (response) => response.error === TIMEOUT_ERROR && response.localized?.code === TIMEOUT_CAPPED_CODE

export function errorHint(response) {
  if (isBlocked(response)) return blockedHint()
  if (response.error !== TIMEOUT_ERROR) return ''
  return isCappedTimeout(response) ? RESPONSE_TEXT.timeoutCappedHint : RESPONSE_TEXT.timeoutHint
}

export function unavailableBody(response, limit) {
  if (response.error !== UNAVAILABLE_ERROR) return ''
  const example = response.localized?.params?.example
  if (response.localized?.code === FILES_UNAVAILABLE_CODE) return RESPONSE_TEXT.unavailable.files({ example, limit })
  if (response.localized?.code === ATTACHMENTS_UNAVAILABLE_CODE) return RESPONSE_TEXT.unavailable.attachments(limit)
  return ''
}
