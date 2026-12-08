import { parseVariableMap, substitutePlaceholders } from '../variables/placeholders'

const WEB_SOCKET_PROTOCOLS = ['ws:', 'wss:']
const TCP_PROTOCOLS = ['mqtt:', 'mqtts:']
const SOCKET_PROTOCOLS = [...WEB_SOCKET_PROTOCOLS, ...TCP_PROTOCOLS]
const SCHEME_SEPARATOR = '//'
export const UPGRADED_PROTOCOLS = { 'http:': 'ws:', 'https:': 'wss:' }
export const DOWNGRADED_PROTOCOLS = { 'ws:': 'http:', 'wss:': 'https:', 'mqtt:': 'http:', 'mqtts:': 'https:' }

const startsWithProtocol = (address, protocols) => {
  const text = address.trim().toLowerCase()
  return protocols.some((protocol) => text.startsWith(protocol + SCHEME_SEPARATOR))
}

export function swapProtocol(address, protocols) {
  const lowered = address.toLowerCase()
  const protocol = Object.keys(protocols).find((candidate) => lowered.startsWith(candidate + SCHEME_SEPARATOR))
  return protocol ? protocols[protocol] + address.slice(protocol.length) : address
}

export const isSocketURL = (address) => startsWithProtocol(address, SOCKET_PROTOCOLS)

export const isTcpURL = (address) => startsWithProtocol(address, TCP_PROTOCOLS)

export function isSocketAddress(address, variablesJSON) {
  const variables = parseVariableMap(variablesJSON)
  return isSocketURL(variables ? substitutePlaceholders(address, variables) : address)
}

export function toHttpURL(address) {
  const url = new URL(address)
  const downgraded = DOWNGRADED_PROTOCOLS[url.protocol]
  return downgraded ? new URL(downgraded + url.href.slice(url.protocol.length)).href : url.href
}

export function toSocketURL(address) {
  let url
  try {
    url = new URL(address.trim())
  } catch {
    return null
  }
  const protocol = UPGRADED_PROTOCOLS[url.protocol] || url.protocol
  if (!SOCKET_PROTOCOLS.includes(protocol)) return null
  if (protocol !== url.protocol) url.protocol = protocol
  url.hash = ''
  return url.href
}
