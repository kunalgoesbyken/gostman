export const ENGLISH = 'en'
export const LANGUAGE_MESSAGE = 'language'

const PLURAL_SUFFIXES = new Set(['zero', 'one', 'two', 'few', 'many', 'other'])
const PLACEHOLDER = /\{\{([A-Za-z][A-Za-z0-9]*)\}\}/g
const PSEUDO_BASES = { 'en-XA': 'en', 'ar-XB': 'ar' }
const PLAIN_COUNT_LANGUAGES = new Set(['en', 'fr', 'de', 'es', 'pt', 'it', 'ro', 'pl', 'ja', 'zh', 'ko', 'ru', 'nl', 'sv', 'da', 'nb', 'no', 'fi', 'cs', 'sk', 'sl', 'hr', 'bg', 'el', 'hu', 'tr', 'uk', 'id', 'vi', 'he', 'th', 'ca', 'et', 'lt', 'lv'])
const FIRST_GROUPED_COUNT = 1000
const GROUP_TRAPS = ['get', 'set', 'has', 'deleteProperty', 'ownKeys', 'getOwnPropertyDescriptor', 'defineProperty', 'getPrototypeOf', 'setPrototypeOf', 'isExtensible', 'preventExtensions']

const state = { language: ENGLISH, catalogue: {}, english: {}, cache: new Map(), formatters: new Map(), plainCounts: true }

const hasIntl = (name) => typeof Intl !== 'undefined' && typeof Intl[name] === 'function'
const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const usable = (value) => (typeof value === 'string' && value !== '' ? value : undefined)
const englishCategory = (count) => (count === 1 ? 'one' : 'other')

export const intlLocale = (language) => PSEUDO_BASES[language] ?? language

function intlInstance(name, locale) {
  if (!hasIntl(name)) return null
  try {
    return new Intl[name](locale)
  } catch {
    return null
  }
}

function formatter(name, fallback) {
  const locale = intlLocale(state.language)
  const key = `${name}:${locale}`
  if (!state.formatters.has(key)) state.formatters.set(key, intlInstance(name, locale) ?? fallback)
  return state.formatters.get(key)
}

const usesPlainCounts = (language) => {
  const parts = intlLocale(language).split('-')
  return PLAIN_COUNT_LANGUAGES.has(parts[0].toLowerCase()) && parts.every((part) => part.length > 1)
}

const isSmallCount = (count) => Number.isInteger(count) && count >= 0 && count < FIRST_GROUPED_COUNT && !Object.is(count, -0)

function pluralCategory(count) {
  if (state.language === ENGLISH) return englishCategory(count)
  return formatter('PluralRules', { select: englishCategory }).select(count)
}

function formatCount(count) {
  if (typeof count !== 'number') return String(count)
  if (state.plainCounts && isSmallCount(count)) return String(count)
  return formatter('NumberFormat', { format: String }).format(count)
}

const lookup = (tree, path) => path.reduce((node, part) => (isPlainObject(node) ? node[part] : undefined), tree)

function pick(tree, path, params, category) {
  const parent = lookup(tree, path.slice(0, -1))
  if (!isPlainObject(parent)) return undefined
  const leaf = path[path.length - 1]
  if (usable(parent[leaf])) return parent[leaf]
  if (!params || params.count === undefined) return undefined
  return usable(parent[`${leaf}_${category(Number(params.count))}`]) ?? usable(parent[`${leaf}_other`])
}

function template(namespace, key, params) {
  const path = key.split('.')
  return pick(state.catalogue[namespace], path, params, pluralCategory) ?? pick(state.english[namespace], path, params, englishCategory)
}

const shownValue = (name, value) => (name === 'count' ? formatCount(value) : String(value))

const filled = (text, params) => text.replace(PLACEHOLDER, (whole, name) => (params && params[name] !== undefined ? shownValue(name, params[name]) : whole))

function filledParts(text, params) {
  const parts = []
  let last = 0
  text.replace(PLACEHOLDER, (whole, name, index) => {
    parts.push(text.slice(last, index))
    parts.push(params && params[name] !== undefined ? (name === 'count' ? formatCount(params[name]) : params[name]) : whole)
    last = index + whole.length
    return whole
  })
  parts.push(text.slice(last))
  return parts.filter((part) => part !== '')
}

export function format(namespace, key, params) {
  const found = template(namespace, key, params)
  return found === undefined ? `${namespace}.${key}` : filled(found, params)
}

export function formatParts(namespace, key, params) {
  const found = template(namespace, key, params)
  return found === undefined ? [`${namespace}.${key}`] : filledParts(found, params)
}

export function hasMessage(namespace, key) {
  const path = key.split('.')
  const leaf = path[path.length - 1]
  return [state.catalogue[namespace], state.english[namespace]].some((tree) => {
    const parent = lookup(tree, path.slice(0, -1))
    return isPlainObject(parent) && (usable(parent[leaf]) !== undefined || usable(parent[`${leaf}_other`]) !== undefined)
  })
}

export function installCatalogue(language, catalogue) {
  state.language = language
  state.catalogue = catalogue || {}
  state.cache.clear()
  state.plainCounts = usesPlainCounts(language)
}

export const activeLanguage = () => state.language

export const catalogueMessage = () => (state.language === ENGLISH ? null : { type: LANGUAGE_MESSAGE, language: state.language, catalogue: state.catalogue })

export function installFromMessage(data) {
  if (!data || data.type !== LANGUAGE_MESSAGE) return false
  installCatalogue(data.language, data.catalogue)
  return true
}

export function registerEnglish(namespace, tree) {
  state.english[namespace] = tree
}

const placeholdersOf = (text) => [...text.matchAll(new RegExp(PLACEHOLDER))].map((match) => match[1])

function pluralBase(key) {
  const cut = key.lastIndexOf('_')
  return cut >= 0 && PLURAL_SUFFIXES.has(key.slice(cut + 1)) ? key.slice(0, cut) : key
}

function groupKeys(tree) {
  const groups = new Map()
  Object.keys(tree).forEach((key) => {
    const name = pluralBase(key)
    const keys = groups.get(name)
    if (keys) keys.push(key)
    else groups.set(name, [key])
  })
  return groups
}

function leafShape(tree, keys) {
  const shape = { plural: false, names: new Set() }
  keys.forEach((key) => {
    shape.plural = shape.plural || pluralBase(key) !== key
    placeholdersOf(tree[key]).forEach((placeholder) => shape.names.add(placeholder))
  })
  return shape
}

function bindArgument({ plural, names }, argument) {
  if (isPlainObject(argument)) return argument
  if (plural) return { count: argument }
  const [only] = names
  return names.size === 1 ? { [only]: argument } : {}
}

function defineValue(target, name, value) {
  Object.defineProperty(target, name, { value, enumerable: true, configurable: true })
}

function defineGetter(target, name, get) {
  Object.defineProperty(target, name, { get, enumerable: true, configurable: true })
}

function memoisedText(namespace, key) {
  const cacheKey = `${namespace}:${key}`
  return () => {
    if (!state.cache.has(cacheKey)) state.cache.set(cacheKey, format(namespace, key))
    return state.cache.get(cacheKey)
  }
}

const hasOwn = (object, name) => Object.prototype.hasOwnProperty.call(object, name)

const childOf = (tree, keys) => keys.reduce((found, key) => (isPlainObject(tree[key]) ? tree[key] : found), null)

function describeLeaf(namespace, tree, keys, key) {
  const shape = leafShape(tree, keys)
  if (shape.plural || shape.names.size > 0) return { value: (argument) => format(namespace, key, bindArgument(shape, argument)) }
  return { get: memoisedText(namespace, key) }
}

function defineLazy(target, name, describe) {
  defineGetter(target, name, () => {
    const descriptor = describe()
    Object.defineProperty(target, name, { ...descriptor, enumerable: true, configurable: true })
    return descriptor.get ? descriptor.get() : descriptor.value
  })
}

function defineExtra(target, name, descriptor) {
  Object.defineProperty(target, name, { ...descriptor, enumerable: true, configurable: true })
}

function fillShape(target, namespace, tree, prefix, extra, defineGroup) {
  const extras = extra ? Object.getOwnPropertyDescriptors(extra) : {}
  groupKeys(tree).forEach((keys, name) => {
    const key = prefix ? `${prefix}.${name}` : name
    const child = childOf(tree, keys)
    const descriptor = hasOwn(extras, name) ? extras[name] : null
    delete extras[name]
    if (descriptor && !(child && isPlainObject(descriptor.value))) defineExtra(target, name, descriptor)
    else if (child) defineGroup(target, name, child, key, descriptor && descriptor.value)
    else defineLazy(target, name, () => describeLeaf(namespace, tree, keys, key))
  })
  Object.keys(extras).forEach((name) => defineExtra(target, name, extras[name]))
  return target
}

function defineShapedGroup(namespace) {
  return (target, name, child, key, extra) => defineLazy(target, name, () => ({ value: shapeOf(namespace, child, key, extra) }))
}

function shapeOf(namespace, tree, prefix, extra) {
  return fillShape({}, namespace, tree, prefix, extra, defineShapedGroup(namespace))
}

const SETTLED_TRAPS = Object.fromEntries(GROUP_TRAPS.map((name) => [name, undefined]))

const GROUP_HANDLER = GROUP_TRAPS.reduce((handler, name) => {
  handler[name] = function (target, ...rest) {
    Object.assign(this, SETTLED_TRAPS)
    this.fill(target)
    return Reflect[name](target, ...rest)
  }
  return handler
}, {})

function lazyGroup(fill) {
  const handler = Object.create(GROUP_HANDLER)
  handler.fill = fill
  return new Proxy({}, handler)
}

function defineLazyGroup(namespace) {
  return (target, name, child, key, extra) => defineValue(target, name, lazyGroup((group) => fillShape(group, namespace, child, key, extra, defineShapedGroup(namespace))))
}

export function messages(namespace, english, adapt) {
  registerEnglish(namespace, english)
  const translate = (key, params) => format(namespace, key, params)
  translate.parts = (key, params) => formatParts(namespace, key, params)
  return fillShape({}, namespace, english, '', adapt ? adapt(translate) : undefined, defineLazyGroup(namespace))
}
