import LIMITS from '../../../../../engine/limits.json'

const SCHEME_AND_SLASHES = /^[a-z][a-z0-9+.-]*:\/\//i
export const HOST_LIMIT = LIMITS.longestHost
export const QUERY_LIMIT = 120

const withoutFragment = (address) => address.split('#')[0]

const clipped = (text, limit) => (text.length > limit ? `${text.slice(0, limit - 1)}…` : text)

export function hostOf(address) {
  if (typeof address !== 'string') return ''
  const rest = address.replace(SCHEME_AND_SLASHES, '')
  const authority = rest.split(/[/?#]/)[0]
  return clipped(authority.slice(authority.lastIndexOf('@') + 1), HOST_LIMIT)
}

export function searchOf(address) {
  if (typeof address !== 'string') return ''
  const [, ...query] = withoutFragment(address).split('?')
  return query.join('?')
}

export const paramsOf = (address) => [...new URLSearchParams(searchOf(address))].map(([key, value]) => ({ key, value }))

export function targetOf(address) {
  const search = searchOf(address)
  return { host: hostOf(address), query: search === '' ? '' : clipped(`?${search}`, QUERY_LIMIT) }
}
