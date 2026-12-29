(function (host, global) {
  'use strict'

  const define = (name, value) => {
    Object.defineProperty(global, name, { value, writable: true, configurable: true, enumerable: false })
  }
  const hide = (target, names) => {
    for (const name of names) {
      const descriptor = Object.getOwnPropertyDescriptor(target, name)
      if (descriptor) Object.defineProperty(target, name, { ...descriptor, enumerable: false })
    }
  }
  const tag = (type, name) => Object.defineProperty(type.prototype, Symbol.toStringTag, { value: name, configurable: true })

  class DOMException extends Error {
    constructor(message = '', name = 'Error') {
      super(message)
      Object.defineProperty(this, 'name', { value: String(name), configurable: true })
    }
    get code() {
      return DOMEXCEPTION_CODES[this.name] || 0
    }
  }
  const DOMEXCEPTION_CODES = { IndexSizeError: 1, NotFoundError: 8, NotSupportedError: 9, InvalidStateError: 11, SyntaxError: 12, SecurityError: 18, NetworkError: 19, AbortError: 20, QuotaExceededError: 22, TimeoutError: 23, DataCloneError: 25 }
  const dataCloneError = (message) => new DOMException(message, 'DataCloneError')
  const abortError = () => new DOMException('This operation was aborted', 'AbortError')

  class Event {
    constructor(type, init = {}) {
      this.type = String(type)
      this.cancelable = Boolean(init.cancelable)
      this.defaultPrevented = false
      this.target = null
    }
    preventDefault() {
      if (this.cancelable) this.defaultPrevented = true
    }
  }

  class EventTarget {
    constructor() {
      Object.defineProperty(this, '_listeners', { value: new Map(), enumerable: false })
    }
    addEventListener(type, listener, options) {
      if (typeof listener !== 'function' && !(listener && typeof listener.handleEvent === 'function')) return
      const list = this._listeners.get(type) || []
      if (list.some((entry) => entry.listener === listener)) return
      list.push({ listener, once: Boolean(options && options.once) })
      this._listeners.set(type, list)
    }
    removeEventListener(type, listener) {
      const list = this._listeners.get(type)
      if (list) this._listeners.set(type, list.filter((entry) => entry.listener !== listener))
    }
    dispatchEvent(event) {
      event.target = this
      for (const entry of [...(this._listeners.get(event.type) || [])]) {
        if (entry.once) this.removeEventListener(event.type, entry.listener)
        if (typeof entry.listener === 'function') entry.listener.call(this, event)
        else entry.listener.handleEvent(event)
      }
      const handler = this['on' + event.type]
      if (typeof handler === 'function') handler.call(this, event)
      return !event.defaultPrevented
    }
  }

  class AbortSignal extends EventTarget {
    constructor() {
      super()
      this.aborted = false
      this.reason = undefined
      this.onabort = null
    }
    throwIfAborted() {
      if (this.aborted) throw this.reason
    }
    static abort(reason) {
      const signal = new AbortSignal()
      signal.aborted = true
      signal.reason = reason === undefined ? abortError() : reason
      return signal
    }
    static timeout(milliseconds) {
      const signal = new AbortSignal()
      setTimeout(() => settle(signal, new DOMException('The operation timed out', 'TimeoutError')), milliseconds)
      return signal
    }
  }

  function settle(signal, reason) {
    if (signal.aborted) return
    signal.aborted = true
    signal.reason = reason === undefined ? abortError() : reason
    signal.dispatchEvent(new Event('abort'))
  }

  class AbortController {
    constructor() {
      this.signal = new AbortSignal()
    }
    abort(reason) {
      settle(this.signal, reason)
    }
  }

  function cloneValue(value, seen) {
    if (typeof value === 'function' || typeof value === 'symbol') throw dataCloneError(String(typeof value === 'function' ? value : value.toString()) + ' could not be cloned.')
    if (value === null || typeof value !== 'object') return value
    if (seen.has(value)) return seen.get(value)
    const remember = (copy) => {
      seen.set(value, copy)
      return copy
    }
    if (value instanceof Date) return remember(new Date(value.getTime()))
    if (value instanceof RegExp) return remember(new RegExp(value.source, value.flags))
    if (value instanceof Boolean || value instanceof Number || value instanceof String) return remember(Object(value.valueOf()))
    if (value instanceof ArrayBuffer) return remember(value.slice(0))
    if (ArrayBuffer.isView(value)) {
      const buffer = cloneValue(value.buffer, seen)
      return remember(value instanceof DataView ? new DataView(buffer, value.byteOffset, value.byteLength) : new value.constructor(buffer, value.byteOffset, value.length))
    }
    if (value instanceof Map) {
      const copy = remember(new Map())
      value.forEach((item, key) => copy.set(cloneValue(key, seen), cloneValue(item, seen)))
      return copy
    }
    if (value instanceof Set) {
      const copy = remember(new Set())
      value.forEach((item) => copy.add(cloneValue(item, seen)))
      return copy
    }
    if (value instanceof Error) {
      const kinds = { EvalError, RangeError, ReferenceError, SyntaxError, TypeError, URIError }
      const copy = remember(new (kinds[value.name] || Error)(value.message))
      if (value.stack !== undefined) copy.stack = value.stack
      if ('cause' in value) copy.cause = cloneValue(value.cause, seen)
      return copy
    }
    if (Array.isArray(value)) {
      const copy = remember(new Array(value.length))
      for (const key of Object.keys(value)) copy[key] = cloneValue(value[key], seen)
      return copy
    }
    if (value instanceof Promise || value instanceof WeakMap || value instanceof WeakSet) throw dataCloneError('#<' + value.constructor.name + '> could not be cloned.')
    const copy = remember({})
    for (const key of Object.keys(value)) copy[key] = cloneValue(value[key], seen)
    return copy
  }

  const structuredClone = function structuredClone(value) {
    if (arguments.length === 0) throw new TypeError("Failed to execute 'structuredClone': 1 argument required, but only 0 present.")
    return cloneValue(value, new Map())
  }

  const windows1252 = '\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178'
  const labels = {
    'utf-8': 'utf-8', utf8: 'utf-8', 'unicode-1-1-utf-8': 'utf-8',
    'utf-16le': 'utf-16le', 'utf-16': 'utf-16le', ucs2: 'utf-16le', 'ucs-2': 'utf-16le',
    latin1: 'windows-1252', 'iso-8859-1': 'windows-1252', ascii: 'windows-1252', 'us-ascii': 'windows-1252', 'windows-1252': 'windows-1252', l1: 'windows-1252',
  }

  const bytesOf = (input) => {
    if (input === undefined) return new Uint8Array(0)
    if (input instanceof ArrayBuffer) return new Uint8Array(input)
    if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
    throw new TypeError("Failed to execute 'decode' on 'TextDecoder': The provided value is not of type '(ArrayBuffer or ArrayBufferView)'.")
  }

  class TextEncoder {
    get encoding() {
      return 'utf-8'
    }
    encode(input = '') {
      return new Uint8Array(host.encode(String(input)))
    }
    encodeInto(source, destination) {
      const text = String(source)
      let read = 0
      let written = 0
      for (const character of text) {
        const encoded = new Uint8Array(host.encode(character))
        if (written + encoded.length > destination.length) break
        destination.set(encoded, written)
        written += encoded.length
        read += character.length
      }
      return { read, written }
    }
  }

  class TextDecoder {
    constructor(label = 'utf-8', options = {}) {
      const encoding = labels[String(label).trim().toLowerCase()]
      if (!encoding) throw new RangeError("Failed to construct 'TextDecoder': The encoding label provided ('" + label + "') is invalid.")
      Object.defineProperty(this, '_encoding', { value: encoding })
      this.fatal = Boolean(options && options.fatal)
      this.ignoreBOM = Boolean(options && options.ignoreBOM)
    }
    get encoding() {
      return this._encoding
    }
    decode(input) {
      const bytes = bytesOf(input)
      if (this._encoding === 'utf-8') {
        const text = host.decode(bytes, this.fatal, this.ignoreBOM)
        if (text === null) throw new TypeError("Failed to execute 'decode' on 'TextDecoder': The encoded data was not valid for encoding utf-8")
        return text
      }
      let text = ''
      if (this._encoding === 'utf-16le') {
        for (let at = 0; at + 1 < bytes.length; at += 2) text += String.fromCharCode(bytes[at] | (bytes[at + 1] << 8))
        if (!this.ignoreBOM && text.charCodeAt(0) === 0xfeff) text = text.slice(1)
        return text
      }
      for (const byte of bytes) text += byte >= 0x80 && byte < 0xa0 ? windows1252[byte - 0x80] : String.fromCharCode(byte)
      return text
    }
  }

  const performance = {
    now: () => host.now(),
    timeOrigin: host.origin,
    toJSON() {
      return { timeOrigin: host.origin }
    },
  }

  const parseURL = (input, base) => {
    const text = host.url(String(input), base === undefined ? '' : String(base))
    if (text === '') throw new TypeError('Invalid URL')
    return JSON.parse(text)
  }

  const percentEncode = (text) => encodeURIComponent(text).replace(/[!'()~]/g, (character) => '%' + character.charCodeAt(0).toString(16).toUpperCase()).replace(/%20/g, '+')

  const ASCII_LIMIT = 0x80
  const CONTINUATION_LAST = 0xbf
  const REPLACEMENT = '\ufffd'
  const LEAD_BYTES = [
    { from: 0xc2, to: 0xdf, extra: 1, low: ASCII_LIMIT, high: CONTINUATION_LAST },
    { from: 0xe0, to: 0xe0, extra: 2, low: 0xa0, high: CONTINUATION_LAST },
    { from: 0xe1, to: 0xec, extra: 2, low: ASCII_LIMIT, high: CONTINUATION_LAST },
    { from: 0xed, to: 0xed, extra: 2, low: ASCII_LIMIT, high: 0x9f },
    { from: 0xee, to: 0xef, extra: 2, low: ASCII_LIMIT, high: CONTINUATION_LAST },
    { from: 0xf0, to: 0xf0, extra: 3, low: 0x90, high: CONTINUATION_LAST },
    { from: 0xf1, to: 0xf3, extra: 3, low: ASCII_LIMIT, high: CONTINUATION_LAST },
    { from: 0xf4, to: 0xf4, extra: 3, low: ASCII_LIMIT, high: 0x8f },
  ]

  const utf8Text = (bytes) => {
    let text = ''
    let at = 0
    while (at < bytes.length) {
      const lead = bytes[at]
      at += 1
      const rule = LEAD_BYTES.find(({ from, to }) => lead >= from && lead <= to)
      if (lead < ASCII_LIMIT) {
        text += String.fromCharCode(lead)
      } else if (rule === undefined) {
        text += REPLACEMENT
      } else {
        let { low, high, extra } = rule
        let point = lead & (0x3f >> extra)
        while (extra > 0 && bytes[at] >= low && bytes[at] <= high) {
          point = (point << 6) | (bytes[at] & 0x3f)
          at += 1
          extra -= 1
          low = ASCII_LIMIT
          high = CONTINUATION_LAST
        }
        text += extra === 0 ? String.fromCodePoint(point) : REPLACEMENT
      }
    }
    return text
  }

  const percentDecode = (text) => text.replace(/\+/g, ' ').replace(/(?:%[0-9a-fA-F]{2})+/g, (run) => utf8Text(run.slice(1).split('%').map((code) => parseInt(code, 16))))

  const usv = (value) => `${value}`.toWellFormed()

  const parseQuery = (text) => text.split('&').filter((part) => part !== '').map((part) => {
    const at = part.indexOf('=')
    return at < 0 ? [percentDecode(part), ''] : [percentDecode(part.slice(0, at)), percentDecode(part.slice(at + 1))]
  })

  const formatQuery = (pairs) => pairs.map(([key, value]) => percentEncode(key) + '=' + percentEncode(value)).join('&')

  const compareUnits = (first, second) => {
    const shared = Math.min(first.length, second.length)
    for (let at = 0; at < shared; at += 1) {
      const gap = first.charCodeAt(at) - second.charCodeAt(at)
      if (gap !== 0) return gap
    }
    return first.length - second.length
  }

  const requireArguments = (given, count, method) => {
    if (given < count) throw new TypeError(`Failed to execute '${method}' on 'URLSearchParams': ${count} argument${count === 1 ? '' : 's'} required, but only ${given} present.`)
  }

  const pairOf = (pair) => {
    const items = Object(pair) === pair && typeof pair[Symbol.iterator] === 'function' ? [...pair] : []
    if (items.length !== 2) throw new TypeError('Each query pair must be an iterable [name, value] tuple')
    return [usv(items[0]), usv(items[1])]
  }

  let attachParams

  class URLSearchParams {
    #pairs = []
    #owner = null
    static {
      attachParams = (owner) => {
        const params = new URLSearchParams()
        params.#owner = owner
        return params
      }
    }
    constructor(init = '') {
      if (Object(init) !== init) {
        const text = usv(init)
        this.#pairs = parseQuery(text.startsWith('?') ? text.slice(1) : text)
      } else if (typeof init[Symbol.iterator] === 'function') {
        this.#pairs = Array.from(init, pairOf)
      } else {
        this.#pairs = Reflect.ownKeys(init).filter((key) => Object.getOwnPropertyDescriptor(init, key).enumerable).map((key) => [usv(key), usv(init[key])])
      }
    }
    #read() {
      return this.#owner ? parseQuery(this.#owner.search.slice(1)) : this.#pairs
    }
    #write(pairs) {
      if (this.#owner) this.#owner.search = formatQuery(pairs)
      else this.#pairs = pairs
    }
    get size() {
      return this.#read().length
    }
    get(name) {
      requireArguments(arguments.length, 1, 'get')
      const key = usv(name)
      const found = this.#read().find(([current]) => current === key)
      return found ? found[1] : null
    }
    getAll(name) {
      requireArguments(arguments.length, 1, 'getAll')
      const key = usv(name)
      return this.#read().filter(([current]) => current === key).map(([, value]) => value)
    }
    has(name, value) {
      requireArguments(arguments.length, 1, 'has')
      const key = usv(name)
      const text = value === undefined ? undefined : usv(value)
      return this.#read().some(([current, held]) => current === key && (text === undefined || held === text))
    }
    append(name, value) {
      requireArguments(arguments.length, 2, 'append')
      this.#write([...this.#read(), [usv(name), usv(value)]])
    }
    set(name, value) {
      requireArguments(arguments.length, 2, 'set')
      const key = usv(name)
      const pairs = this.#read()
      const at = pairs.findIndex(([current]) => current === key)
      const text = usv(value)
      this.#write(at < 0 ? [...pairs, [key, text]] : pairs.flatMap((pair, index) => (index === at ? [[key, text]] : pair[0] === key ? [] : [pair])))
    }
    delete(name, value) {
      requireArguments(arguments.length, 1, 'delete')
      const key = usv(name)
      const text = value === undefined ? undefined : usv(value)
      this.#write(this.#read().filter(([current, held]) => current !== key || (text !== undefined && held !== text)))
    }
    sort() {
      this.#write([...this.#read()].sort(([first], [second]) => compareUnits(first, second)))
    }
    forEach(callback, thisArg) {
      requireArguments(arguments.length, 1, 'forEach')
      if (typeof callback !== 'function') throw new TypeError("Failed to execute 'forEach' on 'URLSearchParams': parameter 1 is not of type 'Function'.")
      for (const [key, value] of this.entries()) callback.call(thisArg, value, key, this)
    }
    *entries() {
      for (let at = 0; at < this.#read().length; at += 1) yield [...this.#read()[at]]
    }
    *keys() {
      for (const [key] of this.entries()) yield key
    }
    *values() {
      for (const [, value] of this.entries()) yield value
    }
    toString() {
      return formatQuery(this.#read())
    }
  }
  Object.defineProperty(URLSearchParams.prototype, Symbol.iterator, { value: URLSearchParams.prototype.entries, writable: true, configurable: true })

  const URL_FIELDS = ['href', 'protocol', 'username', 'password', 'host', 'hostname', 'port', 'pathname', 'search', 'hash', 'origin']

  const SPECIAL_SCHEMES = ['http:', 'https:', 'ws:', 'wss:', 'ftp:', 'file:']
  const FILE_SCHEME = 'file:'
  const MAX_PORT = 65535

  const encodeUserInfo = (value) => String(value).toWellFormed().replace(/[^A-Za-z0-9\-._~!$&'()*+,%]/gu, encodeURIComponent)

  const typed = (value) => String(value).replace(/[\t\n\r]/g, '')

  const hostText = (value, protocol) => {
    const text = typed(value).split(SPECIAL_SCHEMES.includes(protocol) ? /[/\\?#]/ : /[/?#]/)[0]
    return text === '' || text.includes('@') ? null : text
  }

  const portText = (value) => {
    const text = typed(value)
    if (text === '') return ''
    const digits = /^\d+/.exec(text)
    return digits && Number(digits[0]) <= MAX_PORT ? digits[0] : null
  }

  class URL {
    constructor(input, base) {
      if (arguments.length === 0) throw new TypeError("Failed to construct 'URL': 1 argument required, but only 0 present.")
      Object.defineProperty(this, '_parts', { value: parseURL(input, base), writable: true })
      Object.defineProperty(this, '_params', { value: attachParams(this) })
    }
    static canParse(input, base) {
      return host.url(String(input), base === undefined ? '' : String(base)) !== ''
    }
    _change(href) {
      const text = host.url(href, '')
      if (text !== '') this._parts = JSON.parse(text)
    }
    get searchParams() {
      return this._params
    }
    get origin() {
      return this._parts.origin
    }
    get href() {
      return this._parts.href
    }
    set href(value) {
      this._parts = parseURL(value)
    }
    get protocol() {
      return this._parts.protocol
    }
    set protocol(value) {
      const { protocol, href, username, password, port, host: authority } = this._parts
      const scheme = String(value).split(':')[0].toLowerCase() + ':'
      if (!/^[a-z][a-z0-9+.-]*:$/.test(scheme) || SPECIAL_SCHEMES.includes(scheme) !== SPECIAL_SCHEMES.includes(protocol)) return
      if (scheme === FILE_SCHEME && (username || password || port)) return
      if (protocol === FILE_SCHEME && authority === '') return
      this._change(scheme + href.slice(protocol.length))
    }
    get username() {
      return this._parts.username
    }
    set username(value) {
      this._userInfo(encodeUserInfo(value), this._parts.password)
    }
    get password() {
      return this._parts.password
    }
    set password(value) {
      this._userInfo(this._parts.username, encodeUserInfo(value))
    }
    _userInfo(username, password) {
      const { protocol, host: authority, pathname, search, hash } = this._parts
      if (authority === '' || protocol === FILE_SCHEME) return
      const userinfo = username || password ? username + (password ? ':' + password : '') + '@' : ''
      this._change(protocol + '//' + userinfo + authority + pathname + search + hash)
    }
    _authority(hostname, port) {
      const { protocol, username, password, pathname, search, hash } = this._parts
      if (this._isOpaque()) return
      const userinfo = username || password ? username + (password ? ':' + password : '') + '@' : ''
      this._change(protocol + '//' + userinfo + hostname + (port ? ':' + port : '') + pathname + search + hash)
    }
    get host() {
      return this._parts.host
    }
    set host(value) {
      const text = hostText(value, this._parts.protocol)
      const [, hostname, port] = /^(\[[^\]]*\]|[^:]+)(?::(.*))?$/.exec(text === null ? '' : text) || []
      if (hostname && !(port !== undefined && this._parts.protocol === FILE_SCHEME)) this._authority(hostname, (port && portText(port)) || this._parts.port)
    }
    get hostname() {
      return this._parts.hostname
    }
    set hostname(value) {
      const text = hostText(value, this._parts.protocol)
      if (text !== null && !text.replace(/^\[[^\]]*\]/, '').includes(':')) this._authority(text, this._parts.port)
    }
    get port() {
      return this._parts.port
    }
    set port(value) {
      const text = portText(value)
      if (text !== null && this._parts.hostname !== '' && this._parts.protocol !== FILE_SCHEME) this._authority(this._parts.hostname, text)
    }
    get pathname() {
      return this._parts.pathname
    }
    set pathname(value) {
      const { bare, search, hash } = this._pieces()
      const { pathname, protocol } = this._parts
      const text = typed(value)
      if (this._isOpaque() || (!bare.startsWith(protocol + '//') && /^\/\//.test(text))) return
      const rooted = text.startsWith('/') || (text.startsWith('\\') && SPECIAL_SCHEMES.includes(protocol))
      this._change(bare.slice(0, bare.length - pathname.length) + (rooted ? '' : '/') + text.replace(/\?/g, '%3F').replace(/#/g, '%23') + search + hash)
    }
    _isOpaque() {
      const { href, protocol } = this._parts
      return !href.slice(protocol.length).startsWith('/')
    }
    _pieces() {
      const { href } = this._parts
      const [, bare, search, hash] = /^([^?#]*)(\?[^#]*)?(#.*)?$/s.exec(href)
      return { bare, search: search || '', hash: hash || '' }
    }
    get search() {
      return this._parts.search
    }
    set search(value) {
      const { bare, hash } = this._pieces()
      const text = typed(value)
      this._change(bare + (text === '' || text.startsWith('?') ? '' : '?') + text.replace(/#/g, '%23') + hash)
    }
    get hash() {
      return this._parts.hash
    }
    set hash(value) {
      const { bare, search } = this._pieces()
      const text = typed(value)
      this._change(bare + search + (text === '' || text.startsWith('#') ? '' : '#') + text)
    }
    toString() {
      return this._parts.href
    }
    toJSON() {
      return this._parts.href
    }
  }
  hide(URL.prototype, URL_FIELDS)

  class Blob {
    constructor(parts = [], options = {}) {
      const chunks = []
      for (const part of parts) {
        if (part instanceof Blob) chunks.push(part._bytes)
        else if (part instanceof ArrayBuffer) chunks.push(new Uint8Array(part))
        else if (ArrayBuffer.isView(part)) chunks.push(new Uint8Array(part.buffer, part.byteOffset, part.byteLength))
        else chunks.push(new TextEncoder().encode(String(part)))
      }
      const bytes = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0))
      let at = 0
      for (const chunk of chunks) {
        bytes.set(chunk, at)
        at += chunk.length
      }
      Object.defineProperty(this, '_bytes', { value: bytes })
      this.type = options && options.type ? String(options.type).toLowerCase() : ''
    }
    get size() {
      return this._bytes.length
    }
    slice(start = 0, end = this.size, type = '') {
      const bound = (value) => (value < 0 ? Math.max(this.size + value, 0) : Math.min(value, this.size))
      return new Blob([this._bytes.slice(bound(start), bound(end))], { type })
    }
    text() {
      return Promise.resolve(new TextDecoder().decode(this._bytes))
    }
    arrayBuffer() {
      return Promise.resolve(this._bytes.slice().buffer)
    }
  }

  class WeakRef {
    constructor(target) {
      if (target === null || (typeof target !== 'object' && typeof target !== 'function')) throw new TypeError('WeakRef: target must be an object')
      Object.defineProperty(this, '_target', { value: target })
    }
    deref() {
      return this._target
    }
  }

  class FinalizationRegistry {
    constructor(callback) {
      if (typeof callback !== 'function') throw new TypeError('FinalizationRegistry: cleanup must be callable')
    }
    register() {}
    unregister() {
      return false
    }
  }

  const queueMicrotask = function queueMicrotask(callback) {
    if (typeof callback !== 'function') throw new TypeError("Failed to execute 'queueMicrotask' on 'Window': parameter 1 is not of type 'Function'.")
    Promise.resolve().then(callback).catch((error) => setTimeout(() => { throw error }, 0))
  }

  const crypto = global.crypto || {}
  crypto.getRandomValues = function getRandomValues(array) {
    if (!ArrayBuffer.isView(array) || array instanceof Float32Array || array instanceof Float64Array || array instanceof DataView) throw new TypeError("Failed to execute 'getRandomValues' on 'Crypto': The provided value is not of type '(Int8Array or Int16Array or Int32Array or Uint8Array or Uint16Array or Uint32Array or Uint8ClampedArray or BigInt64Array or BigUint64Array)'.")
    if (array.byteLength > 65536) throw new DOMException("Failed to execute 'getRandomValues' on 'Crypto': The ArrayBufferView's byte length (" + array.byteLength + ') exceeds the number of bytes of entropy available via this API (65536).', 'QuotaExceededError')
    host.random(new Uint8Array(array.buffer, array.byteOffset, array.byteLength))
    return array
  }
  define('crypto', crypto)

  const placeSeparators = (digits) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')

  function roundedDigits(value, minimum, maximum) {
    const text = String(value)
    if (/e/.test(text)) {
      const [whole, fraction = ''] = (value >= 1e21 ? BigInt(value).toString() : value.toFixed(maximum)).split('.')
      return [whole, fraction.replace(/0+$/, '').padEnd(minimum, '0')]
    }
    const [whole, fraction = ''] = text.split('.')
    const roundUp = fraction.length > maximum && fraction.charCodeAt(maximum) >= 53
    const digits = (BigInt(whole + fraction.slice(0, maximum).padEnd(maximum, '0')) + (roundUp ? 1n : 0n)).toString().padStart(maximum + 1, '0')
    const cut = digits.length - maximum
    return [digits.slice(0, cut), digits.slice(cut).replace(/0+$/, '').padEnd(minimum, '0')]
  }

  const CURRENCIES = { USD: '$', EUR: '\u20ac', GBP: '\u00a3', JPY: '\u00a5', INR: '\u20b9', CNY: 'CN\u00a5', KRW: '\u20a9', CAD: 'CA$', AUD: 'A$', BRL: 'R$', MXN: 'MX$', CHF: 'CHF\u00a0' }
  const NO_DECIMALS = { JPY: true, KRW: true }

  const WORDING_LOCALES = ['en', 'en-us', 'en-gb', 'en-au', 'en-ca', 'en-nz', 'en-ie']
  const DATE_LOCALES = ['en', 'en-us']

  const english = (locales, kind, allowed = WORDING_LOCALES) => {
    const requested = Array.isArray(locales) ? locales[0] : locales
    if (requested === undefined || allowed.includes(String(requested).toLowerCase())) return requested === undefined ? 'en-US' : String(requested)
    throw new RangeError('gostman run formats ' + kind + ' in English only; "' + requested + '" is not available here')
  }

  class NumberFormat {
    constructor(locales, options = {}) {
      Object.defineProperty(this, '_locale', { value: english(locales, 'numbers') })
      const settings = { ...options }
      const style = settings.style || 'decimal'
      const currency = settings.currency && String(settings.currency).toUpperCase()
      if (style === 'currency' && !currency) throw new TypeError('Currency code is required with currency style.')
      const defaultMin = style === 'currency' ? (NO_DECIMALS[currency] ? 0 : 2) : 0
      const defaultMax = style === 'currency' ? defaultMin : style === 'percent' ? 0 : 3
      const minimum = settings.minimumFractionDigits === undefined ? Math.min(defaultMin, settings.maximumFractionDigits === undefined ? defaultMin : settings.maximumFractionDigits) : Number(settings.minimumFractionDigits)
      const maximum = settings.maximumFractionDigits === undefined ? Math.max(defaultMax, minimum) : Number(settings.maximumFractionDigits)
      if (minimum > maximum || minimum < 0 || maximum > 100) throw new RangeError('maximumFractionDigits value is out of range.')
      Object.defineProperty(this, '_settings', { value: { style, currency, minimum, maximum, integers: Number(settings.minimumIntegerDigits || 1), grouping: settings.useGrouping !== false && settings.useGrouping !== 'false', unit: settings.unit, signDisplay: settings.signDisplay || 'auto' } })
    }
    format(input) {
      const { style, currency, minimum, maximum, integers, grouping, signDisplay } = this._settings
      let value = typeof input === 'bigint' ? input : Number(input)
      if (typeof value === 'number' && Number.isNaN(value)) return 'NaN'
      const negative = typeof value === 'bigint' ? value < 0n : value < 0 || Object.is(value, -0)
      const magnitude = typeof value === 'bigint' ? (negative ? -value : value) : Math.abs(value)
      let body
      if (magnitude === Infinity) {
        body = '\u221e'
      } else {
        const scaled = style === 'percent' && typeof magnitude === 'number' ? Number((magnitude * 100).toPrecision(15)) : magnitude
        let [whole, fraction] = typeof scaled === 'bigint' ? [String(scaled), ''.padEnd(minimum, '0')] : roundedDigits(scaled, minimum, maximum)
        whole = whole.replace(/^0+(?=\d)/, '').padStart(integers, '0')
        body = (grouping ? placeSeparators(whole) : whole) + (fraction ? '.' + fraction : '')
      }
      if (style === 'percent') body += '%'
      if (style === 'currency') body = (CURRENCIES[currency] === undefined ? currency + '\u00a0' : CURRENCIES[currency]) + body
      const zero = /^[0.,]*$/.test(body.replace(/[^0-9.,]/g, '')) && magnitude !== Infinity
      const sign = negative ? '-' : signDisplay === 'always' || (signDisplay === 'exceptZero' && !zero) ? '+' : ''
      return (signDisplay === 'never' ? '' : sign) + body
    }
    resolvedOptions() {
      const { style, currency, minimum, maximum, integers, grouping } = this._settings
      return { locale: this._locale, numberingSystem: 'latn', style, ...(currency && { currency }), minimumIntegerDigits: integers, minimumFractionDigits: minimum, maximumFractionDigits: maximum, useGrouping: grouping ? 'auto' : false }
    }
    static supportedLocalesOf(locales) {
      return [].concat(locales || []).filter((locale) => WORDING_LOCALES.includes(String(locale).toLowerCase()))
    }
  }

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

  const zoneParts = (date, timeZone) => {
    if (timeZone === undefined) {
      return { year: date.getFullYear(), month: date.getMonth(), day: date.getDate(), weekday: date.getDay(), hour: date.getHours(), minute: date.getMinutes(), second: date.getSeconds() }
    }
    const zone = String(timeZone).toUpperCase()
    if (zone !== 'UTC' && zone !== 'GMT' && zone !== 'ETC/UTC') throw new RangeError('Invalid time zone specified: ' + timeZone + ' (gostman run formats dates in UTC or the local time zone only)')
    return { year: date.getUTCFullYear(), month: date.getUTCMonth(), day: date.getUTCDate(), weekday: date.getUTCDay(), hour: date.getUTCHours(), minute: date.getUTCMinutes(), second: date.getUTCSeconds() }
  }

  const DATE_FIELDS = ['weekday', 'year', 'month', 'day']
  const TIME_FIELDS = ['hour', 'minute', 'second']

  const STYLE_FIELDS = {
    full: { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' },
    long: { year: 'numeric', month: 'long', day: 'numeric' },
    medium: { year: 'numeric', month: 'short', day: 'numeric' },
    short: { year: '2-digit', month: 'numeric', day: 'numeric' },
  }
  const TIME_STYLE_FIELDS = {
    full: { hour: 'numeric', minute: '2-digit', second: '2-digit' },
    long: { hour: 'numeric', minute: '2-digit', second: '2-digit' },
    medium: { hour: 'numeric', minute: '2-digit', second: '2-digit' },
    short: { hour: 'numeric', minute: '2-digit' },
  }

  const two = (number) => String(number).padStart(2, '0')

  function fieldsFor(options, required, defaults) {
    const fields = {}
    for (const name of [...DATE_FIELDS, ...TIME_FIELDS]) if (options[name] !== undefined) fields[name] = options[name]
    if (options.dateStyle) Object.assign(fields, STYLE_FIELDS[options.dateStyle])
    if (options.timeStyle) Object.assign(fields, TIME_STYLE_FIELDS[options.timeStyle])
    const named = Object.keys(fields).some((name) => (required === 'date' ? DATE_FIELDS : required === 'time' ? TIME_FIELDS : [...DATE_FIELDS, ...TIME_FIELDS]).includes(name))
    if (!named && !options.dateStyle && !options.timeStyle) {
      if (defaults === 'date' || defaults === 'all') Object.assign(fields, { year: 'numeric', month: 'numeric', day: 'numeric' })
      if (defaults === 'time' || defaults === 'all') Object.assign(fields, { hour: 'numeric', minute: '2-digit', second: '2-digit' })
    }
    return fields
  }

  class DateTimeFormat {
    constructor(locales, options = {}, required = 'any', defaults = 'date') {
      Object.defineProperty(this, '_locale', { value: english(locales, 'dates', DATE_LOCALES) })
      const settings = options || {}
      Object.defineProperty(this, '_settings', { value: { ...settings, fields: fieldsFor(settings, required, defaults) } })
    }
    format(input) {
      const date = input === undefined ? new Date() : new Date(input instanceof Date ? input.getTime() : input)
      if (Number.isNaN(date.getTime())) throw new RangeError('Invalid time value')
      const { fields, timeZone, hour12, hourCycle, dateStyle } = this._settings
      const at = zoneParts(date, timeZone)
      const datePart = []
      const textual = fields.month === 'long' || fields.month === 'short' || fields.month === 'narrow'
      const month = textual ? (fields.month === 'long' ? MONTHS[at.month] : fields.month === 'short' ? MONTHS[at.month].slice(0, 3) : MONTHS[at.month][0]) : fields.month === '2-digit' ? two(at.month + 1) : String(at.month + 1)
      const day = fields.day === '2-digit' ? two(at.day) : String(at.day)
      const year = fields.year === '2-digit' ? two(at.year % 100) : String(at.year)
      const weekday = fields.weekday === 'long' ? DAYS[at.weekday] : fields.weekday === 'short' ? DAYS[at.weekday].slice(0, 3) : fields.weekday === 'narrow' ? DAYS[at.weekday][0] : ''
      let text = ''
      if (textual) {
        const monthDay = [month, fields.day ? day : ''].filter(Boolean).join(' ')
        text = [weekday, fields.year ? (fields.day ? monthDay + ', ' + year : monthDay + ' ' + year) : monthDay].filter(Boolean).join(', ')
      } else {
        if (fields.month) datePart.push(month)
        if (fields.day) datePart.push(day)
        if (fields.year) datePart.push(year)
        text = [weekday, datePart.join('/')].filter(Boolean).join(', ')
      }
      let time = ''
      if (fields.hour !== undefined || fields.minute !== undefined || fields.second !== undefined) {
        const twelve = hour12 === undefined ? hourCycle !== 'h23' && hourCycle !== 'h24' : Boolean(hour12)
        const clock = []
        if (fields.hour !== undefined) clock.push(twelve ? String(at.hour % 12 || 12).padStart(fields.hour === '2-digit' ? 2 : 1, '0') : two(at.hour))
        if (fields.minute !== undefined) clock.push(fields.hour === undefined && fields.minute !== '2-digit' ? String(at.minute) : two(at.minute))
        if (fields.second !== undefined) clock.push(clock.length === 0 && fields.second !== '2-digit' ? String(at.second) : two(at.second))
        time = clock.join(':') + (fields.hour !== undefined && twelve ? ' ' + (at.hour < 12 ? 'AM' : 'PM') : '')
      }
      const joiner = dateStyle === 'full' || dateStyle === 'long' ? ' at ' : ', '
      return [text, time].filter(Boolean).join(joiner)
    }
    formatToParts(input) {
      return [{ type: 'literal', value: this.format(input) }]
    }
    resolvedOptions() {
      const zone = this._settings.timeZone === undefined ? 'UTC' : String(this._settings.timeZone)
      return { locale: this._locale, calendar: 'gregory', numberingSystem: 'latn', timeZone: zone, ...this._settings.fields }
    }
    static supportedLocalesOf(locales) {
      return [].concat(locales || []).filter((locale) => WORDING_LOCALES.includes(String(locale).toLowerCase()))
    }
  }

  const baseLetters = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')

  function collationKey(left, right, { sensitivity = 'variant', numeric = false, caseFirst = 'false' } = {}) {
    const chunks = (text) => (numeric ? text.match(/\d+|\D+/g) || [] : [text])
    const compareText = (first, second) => {
      const a = baseLetters(first).toLowerCase()
      const b = baseLetters(second).toLowerCase()
      return a < b ? -1 : a > b ? 1 : 0
    }
    const firstChunks = chunks(left)
    const secondChunks = chunks(right)
    for (let at = 0; at < Math.max(firstChunks.length, secondChunks.length); at += 1) {
      const a = firstChunks[at]
      const b = secondChunks[at]
      if (a === undefined) return -1
      if (b === undefined) return 1
      const bothNumbers = numeric && /^\d/.test(a) && /^\d/.test(b)
      const result = bothNumbers ? Math.sign(Number(a) - Number(b)) : compareText(a, b)
      if (result !== 0) return result
    }
    if (sensitivity === 'base') return 0
    const accents = left.normalize('NFD').toLowerCase() < right.normalize('NFD').toLowerCase() ? -1 : left.normalize('NFD').toLowerCase() > right.normalize('NFD').toLowerCase() ? 1 : 0
    if (sensitivity !== 'case' && accents !== 0) return accents
    if (sensitivity === 'accent') return 0
    if (left === right) return 0
    const lowerFirst = left.toLowerCase() === left ? -1 : 1
    const sameCase = left.toLowerCase() === right.toLowerCase()
    if (!sameCase) return 0
    return caseFirst === 'upper' ? -lowerFirst : lowerFirst
  }

  class Collator {
    constructor(locales, options = {}) {
      Object.defineProperty(this, '_options', { value: { ...options } })
      Object.defineProperty(this, 'compare', { value: (first, second) => collationKey(String(first), String(second), this._options) })
    }
    resolvedOptions() {
      return { locale: 'en-US', usage: 'sort', sensitivity: this._options.sensitivity || 'variant', ignorePunctuation: false, collation: 'default', numeric: Boolean(this._options.numeric), caseFirst: this._options.caseFirst || 'false' }
    }
    static supportedLocalesOf(locales) {
      return [].concat(locales || []).filter((locale) => WORDING_LOCALES.includes(String(locale).toLowerCase()))
    }
  }

  class PluralRules {
    constructor(locales, options = {}) {
      english(locales, 'plurals')
      Object.defineProperty(this, '_ordinal', { value: options && options.type === 'ordinal' })
    }
    select(value) {
      const number = Number(value)
      if (!this._ordinal) return number === 1 ? 'one' : 'other'
      const tens = number % 100
      if (tens >= 11 && tens <= 13) return 'other'
      return { 1: 'one', 2: 'two', 3: 'few' }[number % 10] || 'other'
    }
  }

  class ListFormat {
    constructor(locales, options = {}) {
      english(locales, 'lists')
      const settings = options || {}
      Object.defineProperty(this, '_type', { value: settings.type || 'conjunction' })
      Object.defineProperty(this, '_style', { value: settings.style || 'long' })
    }
    format(list) {
      const items = Array.from(list, String)
      const word = this._type === 'disjunction' ? 'or' : this._style === 'long' ? 'and' : '&'
      if (this._type === 'unit') return items.join(this._style === 'narrow' ? ' ' : ', ')
      if (items.length < 3) return items.join(' ' + word + ' ')
      return items.slice(0, -1).join(', ') + ', ' + word + ' ' + items[items.length - 1]
    }
  }

  class RelativeTimeFormat {
    constructor(locales, options = {}) {
      english(locales, 'relative times')
      Object.defineProperty(this, '_auto', { value: Boolean(options && options.numeric === 'auto') })
    }
    format(value, unit) {
      const name = String(unit).replace(/s$/, '')
      if (!['second', 'minute', 'hour', 'day', 'week', 'month', 'quarter', 'year'].includes(name)) throw new RangeError('Invalid unit argument for format() \'' + unit + '\'')
      const amount = Number(value)
      const words = { day: { '-1': 'yesterday', 0: 'today', 1: 'tomorrow' }, year: { '-1': 'last year', 0: 'this year', 1: 'next year' }, month: { '-1': 'last month', 0: 'this month', 1: 'next month' }, week: { '-1': 'last week', 0: 'this week', 1: 'next week' } }
      if (this._auto && words[name] && words[name][amount] !== undefined) return words[name][amount]
      const magnitude = Math.abs(amount)
      const label = new NumberFormat('en-US').format(magnitude) + ' ' + name + (magnitude === 1 ? '' : 's')
      return amount < 0 || Object.is(amount, -0) ? label + ' ago' : 'in ' + label
    }
  }

  const Intl = {}
  Object.defineProperty(Intl, Symbol.toStringTag, { value: 'Intl', configurable: true })
  for (const [name, type] of Object.entries({ NumberFormat, DateTimeFormat, Collator, PluralRules, ListFormat, RelativeTimeFormat })) {
    Object.defineProperty(Intl, name, { value: type, writable: true, configurable: true, enumerable: false })
  }

  const defaultFormat = (locales, options) => new NumberFormat(locales, options)
  const numberLocale = function toLocaleString(locales, options) {
    return defaultFormat(locales, options).format(typeof this === 'bigint' ? this : Number(this))
  }
  Object.defineProperty(Number.prototype, 'toLocaleString', { value: numberLocale, writable: true, configurable: true })
  Object.defineProperty(BigInt.prototype, 'toLocaleString', { value: numberLocale, writable: true, configurable: true })

  const dateLocale = (required, defaults) => function (locales, options) {
    if (Number.isNaN(this.getTime())) return 'Invalid Date'
    return new DateTimeFormat(locales, options, required, defaults).format(this)
  }
  Object.defineProperty(Date.prototype, 'toLocaleString', { value: dateLocale('any', 'all'), writable: true, configurable: true })
  Object.defineProperty(Date.prototype, 'toLocaleDateString', { value: dateLocale('date', 'date'), writable: true, configurable: true })
  Object.defineProperty(Date.prototype, 'toLocaleTimeString', { value: dateLocale('time', 'time'), writable: true, configurable: true })

  const nativeCompare = String.prototype.localeCompare
  Object.defineProperty(String.prototype, 'localeCompare', {
    value: function localeCompare(that, locales, options) {
      if (options === undefined && locales === undefined) return nativeCompare.call(this, that)
      return new Collator(locales, options).compare(String(this), String(that))
    },
    writable: true,
    configurable: true,
  })

  const turkic = (locales) => /^(tr|az)(-|$)/i.test(String(Array.isArray(locales) ? locales[0] : locales))
  const nativeUpper = String.prototype.toLocaleUpperCase
  const nativeLower = String.prototype.toLocaleLowerCase
  Object.defineProperty(String.prototype, 'toLocaleUpperCase', { value: function toLocaleUpperCase(locales) { return turkic(locales) ? String(this).replace(/i/g, '\u0130').toUpperCase() : nativeUpper.call(this) }, writable: true, configurable: true })
  Object.defineProperty(String.prototype, 'toLocaleLowerCase', { value: function toLocaleLowerCase(locales) { return turkic(locales) ? String(this).replace(/I/g, '\u0131').replace(/\u0130/g, 'i').toLowerCase() : nativeLower.call(this) }, writable: true, configurable: true })

  if (typeof String.prototype.isWellFormed !== 'function') {
    Object.defineProperty(String.prototype, 'isWellFormed', { value: function isWellFormed() { return !/[\ud800-\udfff]/u.test(String(this)) }, writable: true, configurable: true })
    Object.defineProperty(String.prototype, 'toWellFormed', { value: function toWellFormed() { return String(this).replace(/[\ud800-\udfff]/gu, '\ufffd') }, writable: true, configurable: true })
  }

  const groupBy = (items, callback, target, add) => {
    let index = 0
    for (const item of items) {
      add(target, callback(item, index), item)
      index += 1
    }
    return target
  }
  if (typeof Object.groupBy !== 'function') {
    Object.defineProperty(Object, 'groupBy', { value: (items, callback) => groupBy(items, callback, Object.create(null), (groups, key, item) => (groups[key] ||= []).push(item)), writable: true, configurable: true })
  }
  if (typeof Map.groupBy !== 'function') {
    Object.defineProperty(Map, 'groupBy', { value: (items, callback) => groupBy(items, callback, new Map(), (groups, key, item) => (groups.has(key) ? groups.get(key).push(item) : groups.set(key, [item]))), writable: true, configurable: true })
  }

  define('Intl', Intl)
  define('URL', URL)
  define('URLSearchParams', URLSearchParams)
  define('structuredClone', structuredClone)
  define('TextEncoder', TextEncoder)
  define('TextDecoder', TextDecoder)
  define('performance', performance)
  define('queueMicrotask', queueMicrotask)
  define('AbortController', AbortController)
  define('AbortSignal', AbortSignal)
  define('EventTarget', EventTarget)
  define('Event', Event)
  define('DOMException', DOMException)
  define('Blob', Blob)
  define('WeakRef', WeakRef)
  define('FinalizationRegistry', FinalizationRegistry)
  define('reportError', function reportError(error) { setTimeout(() => { throw error }, 0) })
  define('self', global)
  for (const [type, name] of [[URL, 'URL'], [URLSearchParams, 'URLSearchParams'], [TextEncoder, 'TextEncoder'], [TextDecoder, 'TextDecoder'], [AbortController, 'AbortController'], [AbortSignal, 'AbortSignal'], [Blob, 'Blob'], [EventTarget, 'EventTarget'], [Event, 'Event']]) tag(type, name)
})(__web, globalThis)
