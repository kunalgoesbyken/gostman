import TextWorker from './text.worker.js?worker'
import { createWorkerClient } from './workerClient'

const client = createWorkerClient(TextWorker)
const lanes = new Map()
let loaded = { worker: null, text: null }

function load(text) {
  const worker = client.connect()
  if (loaded.worker === worker && loaded.text === text) return
  loaded = { worker, text }
  client.run('load', { text }).catch(() => {
    loaded = { worker: null, text: null }
  })
}

function start(lane, entry) {
  lane.busy = true
  entry.request().then(entry.resolve, entry.reject).finally(() => {
    lane.busy = false
    const next = lane.waiting
    lane.waiting = null
    if (next) start(lane, next)
  })
}

function newest(name, request) {
  if (!lanes.has(name)) lanes.set(name, { busy: false, waiting: null })
  const lane = lanes.get(name)
  return new Promise((resolve, reject) => {
    const entry = { request, resolve, reject }
    if (!lane.busy) {
      start(lane, entry)
      return
    }
    lane.waiting?.resolve(null)
    lane.waiting = entry
  })
}

function ask(name, text, task, payload) {
  return newest(name, () => {
    load(text)
    return client.run(task, payload)
  })
}

export const findMatchesInWorker = (text, query) => ask('find', text, 'find', { query }).then((result) => result && result.matches)

export const breakRowsInWorker = (text, columns) => ask('rows', text, 'rows', { columns }).then((result) => result && { starts: result.starts, ends: result.ends })
