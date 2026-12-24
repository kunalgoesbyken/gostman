import { SCHEMES, isSecretField } from './authSchemes'
import { fillPlaceholders, placeholderNames } from '../variables/placeholders'
import { fallbackText } from '../variables/callNames'

export const AUTH_SECRET_FIELDS = ['password', 'token', 'value']
export const OAUTH2_SECRET_FIELDS = ['clientSecret', 'accessToken', 'refreshToken', 'idToken', 'password']

const OAUTH2_SECTION = 'oauth2'
const PATH_SEPARATOR = '.'

const schemePaths = Object.values(SCHEMES).flatMap(({ section, fields }) => (
  fields.filter(isSecretField).map(({ key }) => (section ? [section, key] : [key]).join(PATH_SEPARATOR))
))

export const SECRET_PATHS = [...new Set([
  ...AUTH_SECRET_FIELDS,
  ...OAUTH2_SECRET_FIELDS.map((key) => `${OAUTH2_SECTION}${PATH_SEPARATOR}${key}`),
  ...schemePaths,
])]

const isKnownPath = (path) => typeof path === 'string' && SECRET_PATHS.includes(path)

export const knownSecretPaths = (paths) => (Array.isArray(paths) ? paths.filter(isKnownPath) : [])

const isReferenceOnly = (value) => placeholderNames(value).length > 0 && fillPlaceholders(value, fallbackText).trim() === ''

const isLiteralSecret = (value) => typeof value === 'string' && value !== '' && !isReferenceOnly(value)

const readPath = (auth, path) => path.split(PATH_SEPARATOR).reduce((node, key) => node?.[key], auth)

function writePath(auth, path, value) {
  const [first, second] = path.split(PATH_SEPARATOR)
  if (second === undefined) return { ...auth, [first]: value }
  return { ...auth, [first]: { ...auth[first], [second]: value } }
}

export const hasLostSecret = (tab) => Boolean(tab) && knownSecretPaths(tab.strippedAuth).some((path) => !readPath(tab.request.auth, path))

export const untouchedPaths = (paths, before, after) => (
  before.type === after.type ? paths.filter((path) => readPath(before, path) === readPath(after, path)) : []
)

export function withoutAuthSecrets(auth) {
  const paths = SECRET_PATHS.filter((path) => isLiteralSecret(readPath(auth, path)))
  return { auth: paths.reduce((result, path) => writePath(result, path, ''), auth), paths }
}

export function withSavedAuthSecrets(auth, saved, paths) {
  return paths.filter(isKnownPath).reduce((result, path) => {
    const value = readPath(saved, path)
    return readPath(result, path) === '' && isLiteralSecret(value) ? writePath(result, path, value) : result
  }, auth)
}
