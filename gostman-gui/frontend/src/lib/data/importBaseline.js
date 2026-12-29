import { isPlainObject } from '../dataUtils'
import { readStoredJSON, writeStored } from '../storage/storage'

const BASELINES_KEY = 'gostman.importBaselines'
const LOOSE_REQUESTS = ''

export function readBaselines() {
  const stored = readStoredJSON(BASELINES_KEY, {})
  return Object.assign(Object.create(null), isPlainObject(stored) ? stored : {})
}

export function writeBaselines(baselines, folders) {
  const present = new Set([LOOSE_REQUESTS, ...folders.map((folder) => folder.id)])
  writeStored(BASELINES_KEY, JSON.stringify(Object.fromEntries(Object.entries(baselines).filter(([id]) => present.has(id)))))
}

export const withBaselines = (all, more) => Object.fromEntries([...Object.keys(all), ...Object.keys(more)].map((id) => [id, { ...all[id], ...more[id] }]))
