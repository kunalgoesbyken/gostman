import { TAB_BAR_TEXT } from '../tabs/tabBarText'
import { SCHEME_SEPARATOR } from '../webAddress'

const MAX_NAME_CHARACTERS = 80
const PATH_SEPARATOR = '/'
const SUFFIX_SEPARATORS = ['?', '#']
const LOGIN_SEPARATOR = '@'

const withoutLogin = (host) => host.slice(host.lastIndexOf(LOGIN_SEPARATOR) + 1)

const withoutSuffix = (text) => SUFFIX_SEPARATORS.reduce((kept, separator) => kept.split(separator)[0], text)

function targetOf(url) {
  const schemeEnd = url.indexOf(SCHEME_SEPARATOR)
  const firstSlash = url.indexOf(PATH_SEPARATOR)
  const hasScheme = schemeEnd !== -1 && (firstSlash === -1 || schemeEnd < firstSlash)
  const address = hasScheme ? url.slice(schemeEnd + SCHEME_SEPARATOR.length) : url
  const pathStart = address.indexOf(PATH_SEPARATOR)
  const path = pathStart === -1 ? '' : withoutSuffix(address.slice(pathStart))
  return path.length > 1 ? path : withoutLogin(withoutSuffix(pathStart === -1 ? address : address.slice(0, pathStart)))
}

const isDefaultName = (name) => name === '' || name === TAB_BAR_TEXT.newRequest

export function nameOnFirstSave(request) {
  const url = request.url.trim()
  if (request.id || !isDefaultName(request.name) || url === '') return request.name
  return [...`${request.method} ${targetOf(url)}`].slice(0, MAX_NAME_CHARACTERS).join('')
}
