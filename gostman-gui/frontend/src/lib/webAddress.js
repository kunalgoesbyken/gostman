const WEB_PROTOCOLS = ['http:', 'https:']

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
