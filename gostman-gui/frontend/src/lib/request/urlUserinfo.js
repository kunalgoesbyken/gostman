import { SCHEME_SEPARATOR } from '../webAddress'

const AUTHORITY_END = ['/', '?', '#']

export const USERINFO_END = '@'

function authorityStarts(address) {
  const schemeAt = address.indexOf(SCHEME_SEPARATOR)
  if (schemeAt === -1) return [0]
  const start = schemeAt + SCHEME_SEPARATOR.length
  return AUTHORITY_END.some((mark) => address.slice(0, schemeAt).includes(mark)) ? [0, start] : [start]
}

export function splitUserinfo(address) {
  for (const start of authorityStarts(address)) {
    const ends = AUTHORITY_END.map((mark) => address.indexOf(mark, start)).filter((index) => index !== -1)
    const end = ends.length > 0 ? Math.min(...ends) : address.length
    const separatorAt = address.slice(start, end).lastIndexOf(USERINFO_END)
    if (separatorAt !== -1) {
      return {
        head: address.slice(0, start),
        userinfo: address.slice(start, start + separatorAt),
        tail: address.slice(start + separatorAt + USERINFO_END.length),
      }
    }
  }
  return null
}
