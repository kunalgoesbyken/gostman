import { RESPONSE_TEXT } from './responseText'
import { STATUS_UNAUTHORIZED } from '../request/httpStatus'
import { ENCODING_BASE64 } from '../base64'

export const HINT_AUTH = 'auth'
export const HINT_BODY = 'body'

const UNSUPPORTED_TYPE = 415
const FIRST_REDIRECT = 300
const FIRST_ERROR = 400
const MAX_SCANNED_CHARACTERS = 200_000
const LOGIN_WORDS = ['login', 'logon', 'signin', 'sso']
const LOGIN_WORD_PAIRS = [['log', 'in'], ['sign', 'in'], ['sign', 'on']]
const PASSWORD_FIELDS = ['type="password"', "type='password'", 'type=password']
const ACCEPT_HEADERS = ['accept-post', 'accept-patch', 'accept']

const TEXT = RESPONSE_TEXT.hints

const headerValue = (headers, name) => headers?.find(({ key }) => key.toLowerCase() === name)?.value ?? ''

const parsed = (address, base) => {
  try {
    return new URL(address, base)
  } catch {
    return null
  }
}

const isLoginPath = (address) => {
  const words = (parsed(address)?.pathname ?? '').toLowerCase().split(/[^a-z0-9]+/)
  return words.some((word) => LOGIN_WORDS.includes(word)) || words.some((word, index) => LOGIN_WORD_PAIRS.some(([first, second]) => word === first && words[index + 1] === second))
}

const hasPasswordField = (response) => {
  if (response.bodyEncoding === ENCODING_BASE64) return false
  const text = (response.body ?? '').slice(0, MAX_SCANNED_CHARACTERS).toLowerCase()
  return PASSWORD_FIELDS.some((field) => text.includes(field))
}

const isHtml = (response) => (response.contentType || '').toLowerCase().includes('html')

function signInPageHint(response) {
  const hops = response.timeline?.hops ?? []
  const isRedirected = response.statusCode >= FIRST_REDIRECT && response.statusCode < FIRST_ERROR
  const asked = hops[0]?.url
  if (!asked || isLoginPath(asked) || (!isRedirected && hops.length < 2)) return null
  if (isRedirected) {
    const target = parsed(headerValue(response.headers, 'location'), asked)?.href ?? ''
    return isLoginPath(target) ? { address: target } : null
  }
  const reached = response.url
  const looksLikeSignIn = isLoginPath(reached) || hasPasswordField(response)
  return isHtml(response) && looksLikeSignIn ? { address: reached } : null
}

function unauthorizedHint(response) {
  const challenge = headerValue(response.headers, 'www-authenticate')
  const text = response.tokenRenewed ? TEXT.unauthorizedRenewed : challenge ? TEXT.unauthorizedChallenge(challenge) : TEXT.unauthorized
  return { text, action: HINT_AUTH }
}

function unsupportedTypeHint(response) {
  const sentType = headerValue(response.request?.headers, 'content-type')
  const accepted = ACCEPT_HEADERS.map((name) => headerValue(response.headers, name)).find((value) => value !== '')
  const lead = sentType ? TEXT.unsupportedType(sentType) : TEXT.unsupportedNoType
  return { text: accepted ? `${lead} ${TEXT.accepts(accepted)}` : lead, action: HINT_BODY }
}

export function responseHint(response) {
  if (!response || response.error) return null
  if (response.statusCode === STATUS_UNAUTHORIZED) return unauthorizedHint(response)
  if (response.statusCode === UNSUPPORTED_TYPE) return unsupportedTypeHint(response)
  const signIn = signInPageHint(response)
  return signIn ? { text: TEXT.signInPage(signIn.address), action: HINT_AUTH, hasRedirects: true } : null
}
