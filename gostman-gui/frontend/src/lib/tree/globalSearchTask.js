import SearchWorker from './globalSearch.worker.js?worker'
import { SEARCH_HARD_LIMIT_MS, SEARCH_IDLE_MS } from './globalSearchLimits'

export const TIMED_OUT = 'timedOut'

let session = null

function end() {
  if (!session) return
  clearTimeout(session.timer)
  clearTimeout(session.idleTimer)
  session.worker.terminate()
  session.cancel?.()
  session = null
}

export const closeSearchWorker = end

const openSession = () => ({ worker: new SearchWorker(), ids: new Map(), nextId: 0, timer: 0, idleTimer: 0, cancel: null })

function syncDocuments(documents) {
  const upserts = []
  const order = documents.map((document) => {
    if (!session.ids.has(document)) {
      session.ids.set(document, session.nextId)
      upserts.push([session.nextId, document])
      session.nextId += 1
    }
    return session.ids.get(document)
  })
  const current = new Set(documents)
  session.ids.forEach((_, document) => {
    if (!current.has(document)) session.ids.delete(document)
  })
  return { upserts, order }
}

export function searchInWorker(documents, query) {
  const isBusy = Boolean(session?.cancel)
  if (isBusy) end()
  clearTimeout(session?.idleTimer)
  session ||= openSession()
  const own = session
  return new Promise((resolve, reject) => {
    const finish = (settle, value) => {
      if (session !== own) return
      clearTimeout(own.timer)
      own.cancel = null
      own.idleTimer = setTimeout(end, SEARCH_IDLE_MS)
      settle(value)
    }
    const fail = (settle, error) => {
      if (session !== own) return
      own.cancel = null
      end()
      settle(error)
    }
    own.timer = setTimeout(() => fail(reject, new Error(TIMED_OUT)), SEARCH_HARD_LIMIT_MS)
    own.cancel = () => resolve(null)
    own.worker.onmessage = ({ data }) => (data.failure ? fail(reject, new Error(data.failure)) : finish(resolve, data))
    own.worker.onerror = (event) => {
      event.preventDefault()
      fail(reject, new Error(event.message))
    }
    own.worker.postMessage({ ...syncDocuments(documents), query })
  })
}
