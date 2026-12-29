import { parseJSON } from '../dataUtils'
import { exclusively } from './webLock'

const TAB_ID_KEY = 'gostman.tab'
const SEPARATOR = ':'
const INDEX_SUFFIX = '-tabs'
const MAX_RECORDS = 10
const LOCK_PREFIX = `${TAB_ID_KEY}${SEPARATOR}`

const locks = () => globalThis.navigator?.locks

const rememberId = (id) => {
  try {
    sessionStorage.setItem(TAB_ID_KEY, id)
  } catch {
    return
  }
}

function storedId() {
  try {
    return sessionStorage.getItem(TAB_ID_KEY)
  } catch {
    return null
  }
}

function holdLock(id) {
  const available = locks()
  if (!available) return Promise.resolve(true)
  return new Promise((resolve) => {
    available
      .request(`${LOCK_PREFIX}${id}`, { ifAvailable: true }, (lock) => {
        resolve(Boolean(lock))
        return lock ? new Promise(() => {}) : undefined
      })
      .catch(() => resolve(true))
  })
}

async function claimTab() {
  const stored = storedId()
  if (stored && (await holdLock(stored))) return { id: stored, parent: null }
  const id = crypto.randomUUID()
  rememberId(id)
  await holdLock(id)
  return { id, parent: stored }
}

async function liveTabIds() {
  try {
    const { held } = await locks().query()
    return new Set(held.filter(({ name }) => name.startsWith(LOCK_PREFIX)).map(({ name }) => name.slice(LOCK_PREFIX.length)))
  } catch {
    return new Set()
  }
}

const recordKey = (key, id) => `${key}${SEPARATOR}${id}`

const indexKey = (key) => `${key}${INDEX_SUFFIX}`

export function webTabDrafts(records) {
  const tab = claimTab()

  const readIndex = async (target, key) => parseJSON(await target.read(indexKey(key)) ?? '', {})

  async function read(key) {
    const { id, parent } = await tab
    const target = await records()
    const own = await target.read(recordKey(key, id))
    if (own !== null) return own
    const inheritedFrom = parent ? await target.read(recordKey(key, parent)) : null
    if (inheritedFrom !== null) return inheritedFrom
    const [newest] = Object.entries(await readIndex(target, key)).sort(([, first], [, second]) => second - first)
    const inherited = newest ? await target.read(recordKey(key, newest[0])) : null
    return inherited ?? target.read(key)
  }

  const touch = (target, key, id) => exclusively(indexKey(key), async () => {
    const index = await readIndex(target, key)
    const entries = { ...index, [id]: Date.now() }
    const excess = Object.keys(entries).length - MAX_RECORDS
    const dropped = []
    if (excess > 0) {
      const alive = await liveTabIds()
      const oldest = Object.keys(entries)
        .filter((other) => other !== id && !alive.has(other))
        .sort((first, second) => entries[first] - entries[second])
      dropped.push(...oldest.slice(0, excess))
    }
    await Promise.all(dropped.map((other) => target.remove(recordKey(key, other))))
    if (Object.keys(index).length === 0) await target.remove(key)
    await target.write(indexKey(key), JSON.stringify(Object.fromEntries(Object.entries(entries).filter(([other]) => !dropped.includes(other)))))
  })

  async function write(key, text) {
    const { id } = await tab
    const target = await records()
    await target.write(recordKey(key, id), text)
    await touch(target, key, id)
  }

  const remove = async (key) => {
    const { id } = await tab
    return (await records()).remove(recordKey(key, id))
  }

  return { read, write, remove }
}
