const SCHEME_SEPARATOR = '://'
const AUTHORITY_END = ['/', '?', '#']

export const USERINFO_END = '@'

export function splitUserinfo(address) {
  const schemeAt = address.indexOf(SCHEME_SEPARATOR)
  if (schemeAt === -1) return null
  const start = schemeAt + SCHEME_SEPARATOR.length
  const ends = AUTHORITY_END.map((mark) => address.indexOf(mark, start)).filter((index) => index !== -1)
  const end = ends.length > 0 ? Math.min(...ends) : address.length
  const separatorAt = address.slice(start, end).lastIndexOf(USERINFO_END)
  if (separatorAt === -1) return null
  return {
    head: address.slice(0, start),
    userinfo: address.slice(start, start + separatorAt),
    tail: address.slice(start + separatorAt + USERINFO_END.length),
  }
}
