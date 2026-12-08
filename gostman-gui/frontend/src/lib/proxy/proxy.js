import { PROXY_AUTHS, PROXY_AUTH_NONE, PROXY_CUSTOM, PROXY_NONE, PROXY_PAC, PROXY_SYSTEM, proxyAuthOf } from '../auth/network'
import { PROXY_TEXT as TEXT } from './proxyText'

export const PROXY_INHERIT = ''
const OPTION_KEY = 'proxy'
const ADDRESSED_MODES = [PROXY_CUSTOM, PROXY_PAC]
const SET_MODES = [PROXY_SYSTEM, PROXY_NONE, ...ADDRESSED_MODES]

export const NO_PROXY_SETTING = Object.freeze({ mode: PROXY_INHERIT, url: '', bypass: '', auth: PROXY_AUTH_NONE })

const textOf = (value) => (typeof value === 'string' ? value : '')

export function normalizeProxy(raw) {
  const mode = SET_MODES.includes(raw?.mode) ? raw.mode : PROXY_INHERIT
  if (mode === PROXY_INHERIT) return NO_PROXY_SETTING
  return {
    mode,
    url: ADDRESSED_MODES.includes(mode) ? textOf(raw.url) : '',
    bypass: mode === PROXY_NONE ? '' : textOf(raw.bypass),
    auth: mode === PROXY_CUSTOM ? proxyAuthOf(raw.auth, raw.negotiate) : PROXY_AUTH_NONE,
  }
}

export const isProxySet = (proxy) => normalizeProxy(proxy).mode !== PROXY_INHERIT

export const withProxyMode = (proxy, mode) => normalizeProxy({ ...proxy, mode })

export const proxyChoices = (unsetLabel) => [
  { value: PROXY_INHERIT, label: unsetLabel },
  ...SET_MODES.map((mode) => ({ value: mode, label: TEXT.modes[mode] })),
]

export const proxyAuthChoices = () => PROXY_AUTHS.map((auth) => ({ value: auth, label: TEXT.auths[auth || 'none'] }))

export function optionsWithProxy(options, proxy) {
  const kept = Object.fromEntries(Object.entries(options).filter(([name]) => name !== OPTION_KEY))
  return isProxySet(proxy) ? { ...kept, [OPTION_KEY]: normalizeProxy(proxy) } : kept
}

const proxyOf = (holder) => normalizeProxy(holder?.proxy)

export const hasProxySetting = (request) => isProxySet(request.options?.proxy) || (request.inherited ?? []).some((layer) => isProxySet(layer.proxy))

export const socketRoute = (request, variables) => ({
  options: { proxy: proxyOf(request.options) },
  inherited: (request.inherited ?? []).map((layer) => ({ name: layer.name, proxy: proxyOf(layer) })),
  variables,
})

export const isProxyNotable = (decision) => Boolean(decision && (decision.via || decision.withheld || decision.level !== PROXY_SYSTEM))
