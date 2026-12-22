import { COOKIES_TEXT as TEXT } from './cookiesText'
import { identityOf } from './cookies'
import { withoutLeadingDot } from '../scripting/scriptCookies'

export const SAME_SITE_VALUES = ['Lax', 'Strict', 'None']

const MAX_NAME_AND_VALUE_BYTES = 4096
const ROOT_PATH = '/'
const HOST_PREFIX = '__host-'
const SECURE_PREFIX = '__secure-'
const SAME_SITE_NONE = 'None'
const FIRST_PRINTABLE = 0x20
const LAST_PRINTABLE = 0x7e
const VALUE_FORBIDDEN = ['"', ';', '\\']
const TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/u
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/u

export const BLANK_DRAFT = { name: '', value: '', domain: '', path: ROOT_PATH, expires: '', hostOnly: true, secure: false, httpOnly: false, sameSite: '' }

const pad = (number) => String(number).padStart(2, '0')

export function inputTime(text) {
  const time = new Date(text)
  if (text === '' || Number.isNaN(time.getTime())) return ''
  return `${time.getFullYear()}-${pad(time.getMonth() + 1)}-${pad(time.getDate())}T${pad(time.getHours())}:${pad(time.getMinutes())}`
}

export const draftOf = (cookie) => ({
  name: cookie.name,
  value: cookie.value,
  domain: cookie.domain,
  path: cookie.path || ROOT_PATH,
  expires: inputTime(cookie.expires),
  hostOnly: cookie.hostOnly !== false,
  secure: cookie.secure === true,
  httpOnly: cookie.httpOnly === true,
  sameSite: cookie.sameSite ?? '',
})

const hostOf = (domain) => withoutLeadingDot(domain.trim()).toLowerCase()

function isHost(host) {
  if (host === '') return false
  try {
    const url = new URL(`http://${host.includes(':') ? `[${host}]` : host}`)
    return url.hostname === (host.includes(':') ? `[${host}]` : host) && url.port === '' && url.pathname === ROOT_PATH && url.search === '' && url.username === ''
  } catch {
    return false
  }
}

const isIpAddress = (host) => host.includes(':') || IPV4.test(host)

const hasControl = (text) => Array.from(text).some((character) => character.charCodeAt(0) < FIRST_PRINTABLE || character.charCodeAt(0) > LAST_PRINTABLE)

const hasForbidden = (text) => hasControl(text) || VALUE_FORBIDDEN.some((character) => text.includes(character))

const byteLength = (text) => new TextEncoder().encode(text).length

const pathOf = (draft) => draft.path.trim() || ROOT_PATH

const expiryOf = (draft) => (draft.expires === '' ? '' : new Date(draft.expires).toUTCString())

const hasPrefix = (name, prefix) => name.toLowerCase().startsWith(prefix)

function problemsOf(draft, host) {
  const problems = []
  const path = pathOf(draft)
  if (draft.name === '') problems.push(TEXT.problems.nameRequired)
  else if (!TOKEN.test(draft.name)) problems.push(TEXT.problems.nameInvalid)
  if (hasForbidden(draft.value)) problems.push(TEXT.problems.valueInvalid)
  if (byteLength(draft.name) + byteLength(draft.value) > MAX_NAME_AND_VALUE_BYTES) problems.push(TEXT.problems.tooLong)
  if (host === '') problems.push(TEXT.problems.domainRequired)
  else if (!isHost(host)) problems.push(TEXT.problems.domainInvalid)
  if (!path.startsWith(ROOT_PATH) || path.includes(';') || hasControl(path)) problems.push(TEXT.problems.pathInvalid)
  if (draft.expires !== '' && !(new Date(draft.expires).getTime() > Date.now())) problems.push(TEXT.problems.expiresPast)
  if (hasPrefix(draft.name, HOST_PREFIX) && !(draft.secure && draft.hostOnly && path === ROOT_PATH)) problems.push(TEXT.problems.hostPrefix)
  if (hasPrefix(draft.name, SECURE_PREFIX) && !draft.secure) problems.push(TEXT.problems.securePrefix)
  return problems
}

function warningsOf(draft, host, replaces) {
  const warnings = []
  if (draft.sameSite === SAME_SITE_NONE && !draft.secure) warnings.push(TEXT.warnings.sameSiteNone)
  if (!draft.hostOnly && host !== '' && (isIpAddress(host) || !host.includes('.'))) warnings.push(TEXT.warnings.domainHostOnly)
  if (replaces) warnings.push(TEXT.warnings.replaces)
  return warnings
}

export function cookieFromDraft(draft, original) {
  const keepsExpiry = original && inputTime(original.expires) === draft.expires
  return {
    name: draft.name,
    value: draft.value,
    domain: hostOf(draft.domain),
    path: pathOf(draft),
    expires: keepsExpiry ? original.expires : expiryOf(draft),
    secure: draft.secure,
    httpOnly: draft.httpOnly,
    hostOnly: draft.hostOnly,
    expired: false,
    ...(draft.sameSite !== '' && { sameSite: draft.sameSite }),
    ...(original?.disabled && { disabled: true }),
  }
}

export function checkDraft(draft, original, cookies) {
  const host = hostOf(draft.domain)
  const next = cookieFromDraft(draft, original)
  const replaces = cookies.some((cookie) => identityOf(cookie) === identityOf(next) && (!original || identityOf(original) !== identityOf(next)))
  return { problems: problemsOf(draft, host), warnings: warningsOf(draft, host, replaces) }
}
