import { asArray, isEqual, isPlainObject, lookup } from '../dataUtils'
import { identityOf } from '../auth/cookies'
import { historyIdentityOf } from '../tree/historyIdentity'
import { callsOf, compactCall, newestFirst } from '../response/callHistory'

const idOf = (item) => item?.id

const KEYS = {
  folders: idOf,
  flows: idOf,
  specs: idOf,
  environments: idOf,
  globals: idOf,
  cookies: identityOf,
  history: historyIdentityOf,
}

const mergeValue = (base, theirs, ours) => (isEqual(ours, base) ? theirs : ours)

function mergeRecord(base, theirs, ours) {
  if (!isPlainObject(theirs) || !isPlainObject(ours)) return mergeValue(base, theirs, ours)
  const before = isPlainObject(base) ? base : {}
  const keys = new Set([...Object.keys(theirs), ...Object.keys(ours)])
  const entries = [...keys].map((key) => [key, mergeValue(lookup(before, key), lookup(theirs, key), lookup(ours, key))])
  return Object.fromEntries(entries.filter(([, value]) => value !== undefined))
}

const callKey = (call) => `${call.at}\n${call.responseId}`

function mergeCalls(base, theirs, ours) {
  const earlier = new Set(callsOf(base).map(callKey))
  const theirKeys = new Set(callsOf(theirs).map(callKey))
  const ourKeys = new Set(callsOf(ours).map(callKey))
  const merged = new Map()
  for (const call of [...callsOf(theirs), ...callsOf(ours)]) {
    const key = callKey(call)
    if (!earlier.has(key) || (theirKeys.has(key) && ourKeys.has(key))) merged.set(key, compactCall(call))
  }
  return newestFirst([...merged.values()])
}

function mergeHistoryEntry(base, theirs, ours) {
  const later = Date.parse(theirs.timestamp) > Date.parse(ours.timestamp) ? theirs : ours
  return { ...later, calls: mergeCalls(base, theirs, ours) }
}

const COMBINE = { history: mergeHistoryEntry }

function mergeItem(combine, base, theirs, ours) {
  if (isEqual(ours, base)) return theirs
  if (isEqual(theirs, base) || isEqual(theirs, ours)) return ours
  return combine(base, theirs, ours)
}

function mergeList(name, base, theirs, ours) {
  const keyOf = KEYS[name]
  const combine = COMBINE[name] ?? mergeRecord
  const before = new Map(base.map((item) => [keyOf(item), item]))
  const mine = new Map(ours.map((item) => [keyOf(item), item]))
  const merged = []
  const seen = new Set()
  for (const item of theirs) {
    const key = keyOf(item)
    seen.add(key)
    if (mine.has(key)) merged.push(mergeItem(combine, before.get(key), item, mine.get(key)))
    else if (!before.has(key)) merged.push(item)
  }
  for (const item of ours) {
    const key = keyOf(item)
    if (!seen.has(key) && (!before.has(key) || !isEqual(item, before.get(key)))) merged.push(item)
  }
  return merged
}

export function mergeSection(name, base, theirs, ours) {
  if (isEqual(theirs, base)) return ours
  if (Object.hasOwn(KEYS, name)) return mergeList(name, asArray(base), asArray(theirs), asArray(ours))
  return mergeRecord(base, theirs, ours)
}
