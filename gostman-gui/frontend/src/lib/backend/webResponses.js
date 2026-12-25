import { READ_ONLY, READ_WRITE, indexedStore, settled } from './indexedStore'
import { MINUTE_MS } from '../time'

const ID_ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz'
const ID_RANDOM = 8
const PRUNE_GRACE_MS = MINUTE_MS
const STAMP_PATTERN = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(\d{3})Z-/

const withStore = indexedStore('gostman-responses', 'responses', { keyPath: 'id' })

function newId(at) {
  const random = Array.from(crypto.getRandomValues(new Uint8Array(ID_RANDOM)), (value) => ID_ALPHABET[value % ID_ALPHABET.length]).join('')
  return `${at.toISOString().replace(/[-:.]/g, '')}-${random}`
}

function timeOfId(id) {
  const parts = STAMP_PATTERN.exec(id)
  if (!parts) return 0
  const [, year, month, day, hours, minutes, seconds, milliseconds] = parts.map(Number)
  return Date.UTC(year, month - 1, day, hours, minutes, seconds, milliseconds)
}

async function keep(record) {
  const at = new Date()
  const kept = { ...record, id: newId(at), at: at.toISOString(), source: { kind: 'app' } }
  await withStore(READ_WRITE, (store) => settled(store.put(kept)))
  return kept.id
}

async function read(id) {
  const record = await withStore(READ_ONLY, (store) => settled(store.get(id)))
  if (!record) throw new Error(`The kept response ${id} is gone.`)
  return record
}

const prune = (kept, everything) => withStore(READ_WRITE, async (store) => {
  const keepIds = new Set(kept)
  const before = everything ? Infinity : Date.now() - PRUNE_GRACE_MS
  const ids = await settled(store.getAllKeys())
  await Promise.all(ids.filter((id) => !keepIds.has(id) && timeOfId(id) < before).map((id) => settled(store.delete(id))))
})

export const clearKeptResponses = () => withStore(READ_WRITE, (store) => settled(store.clear()))

export const webResponses = {
  keep,
  read,
  collect: null,
  prune,
}
