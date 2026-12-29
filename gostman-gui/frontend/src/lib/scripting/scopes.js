import { substitutePlaceholders, variableMap } from '../variables/placeholders'

export const SCOPE_ENVIRONMENT = 'environment'
export const SCOPE_SESSION = 'session'
export const SCOPE_COLLECTION = 'collection'
export const SCOPE_GLOBAL = 'global'
export const SCOPE_FOLDER = 'folder'
export const SCOPE_REQUEST = 'request'
export const PROCESS_PREFIX = 'process.env.'

const SCOPES = [SCOPE_ENVIRONMENT, SCOPE_SESSION, SCOPE_COLLECTION, SCOPE_GLOBAL]
const READ_ONLY_SCOPES = [SCOPE_FOLDER, SCOPE_REQUEST]

const storable = (value) => (value !== null && typeof value === 'object' ? JSON.stringify(value) : value)

const asLayers = (layers) => (Array.isArray(layers) ? layers : []).map((layer) => ({ scope: layer?.scope || '', values: { ...layer?.values } }))

function withEveryScope(layers) {
  const missing = [...SCOPES, ...READ_ONLY_SCOPES].filter((scope) => !layers.some((layer) => layer.scope === scope))
  return [...missing.map((scope) => ({ scope, values: {} })), ...layers]
}

function layeredView(layers, draw) {
  const holder = (name) => [...layers].reverse().find((layer) => Object.hasOwn(layer.values, name))
  const all = () => Object.assign({}, ...layers.map((layer) => layer.values))
  return {
    get: (name) => holder(name)?.values[name],
    has: (name) => holder(name) !== undefined,
    all,
    interpolate: (text) => substitutePlaceholders(String(text), variableMap(all()), draw),
  }
}

export function createScopes(source, draw) {
  const layers = withEveryScope(asLayers(source))
  const writes = Object.fromEntries(SCOPES.map((scope) => [scope, {}]))
  const valuesOf = (scope) => layers.find((layer) => layer.scope === scope).values
  const session = valuesOf(SCOPE_SESSION)
  const layered = layeredView(layers, draw)
  const scopeOf = (scope) => {
    const values = valuesOf(scope)
    const set = (name, value) => {
      values[name] = storable(value)
      writes[scope][name] = values[name]
      if (scope === SCOPE_SESSION) return
      delete session[name]
      delete writes[SCOPE_SESSION][name]
    }
    const unset = (name) => {
      delete values[name]
      writes[scope][name] = null
    }
    return {
      get: (name) => values[name],
      has: (name) => Object.hasOwn(values, name),
      set,
      unset,
      all: () => ({ ...values }),
      clear: () => Object.keys(values).forEach(unset),
      interpolate: layered.interpolate,
    }
  }
  const readOnlyScopeOf = (scope) => {
    const values = valuesOf(scope)
    const has = (name) => Object.hasOwn(values, name)
    return { get: (name) => (has(name) ? values[name] : undefined), has, all: () => ({ ...values }) }
  }
  return {
    ...Object.fromEntries(SCOPES.map((scope) => [scope, scopeOf(scope)])),
    ...Object.fromEntries(READ_ONLY_SCOPES.map((scope) => [scope, readOnlyScopeOf(scope)])),
    layered,
    fill: (text) => substitutePlaceholders(String(text), variableMap(layered.all())),
    writes,
  }
}
