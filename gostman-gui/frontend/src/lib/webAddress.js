const WEB_PROTOCOLS = ['http:', 'https:']
const DEFAULT_SCHEME = 'https://'
const LOCAL_SCHEME = 'http://'
const LOCAL_HOST = 'localhost'
const IPV6_START = '['
const HOST_NAME = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/
const IPV4_PARTS = 4

export const SCHEME_SEPARATOR = '://'

export function webUrl(text) {
  try {
    const url = new URL(text)
    return WEB_PROTOCOLS.includes(url.protocol) ? url : null
  } catch {
    return null
  }
}

export const isWebAddress = (text) => webUrl(text) !== null

const isNumber = (part) => part !== '' && !Number.isNaN(Number(part))

const isDottedQuad = (hostname) => {
  const parts = hostname.split('.')
  return parts.length === IPV4_PARTS && parts.every(isNumber)
}

const isPlainHost = (hostname) => hostname === LOCAL_HOST || hostname.startsWith(IPV6_START) || isDottedQuad(hostname)

export const withScheme = (address) => {
  const trimmed = address.trim()
  if (trimmed.includes(SCHEME_SEPARATOR)) return trimmed
  const secure = `${DEFAULT_SCHEME}${trimmed}`
  const url = webUrl(secure)
  return url && isPlainHost(url.hostname) ? `${LOCAL_SCHEME}${trimmed}` : secure
}

function namesHost(url, text) {
  const { hostname } = url
  if (url.username !== '') return false
  if (hostname === LOCAL_HOST) return url.port !== '' || url.pathname !== '/'
  if (isDottedQuad(hostname)) return text.startsWith(hostname)
  return HOST_NAME.test(hostname) && !isNumber(hostname.split('.').at(-1))
}

export function addressUrl(text) {
  const trimmed = text.trim()
  const url = webUrl(withScheme(trimmed))
  if (!url || trimmed.includes(SCHEME_SEPARATOR)) return url
  return namesHost(url, trimmed) ? url : null
}
