import { getPreferences } from '../appearance/preferences'
import { MEGABYTE } from '../byteUnits'
import { DATA_TEXT } from '../dataText'
import { omit } from '../dataUtils'
import { normalizeRequest } from '../request/request'
import { withoutActiveContent } from '../secrets/activeContent'
import { useAppStore } from '../../store/appStore'
import { shownUrl } from '../shownUrl'
import { callFromResponse, keptResponseIds } from './callHistory'
import { HISTORY_BYTES, KEPT_BODY_BYTES } from './historyBudget'
import { httpStatusOf } from './response'
import { messageOf } from './responseError'
import { targetOf } from './sentUrl'

const PRUNE_DELAY_MS = 2000
const COLLECT_INTERVAL_MS = 5000
const READ_CACHE_SIZE = 8

const store = () => useAppStore.getState()

export function keptLimits() {
  const { keptResponses, keptResponseMegabytes, historyEntries } = getPreferences()
  return { perRequest: keptResponses, bodyBytes: keptResponseMegabytes * MEGABYTE, total: historyEntries * keptResponses }
}

export function historyLimits() {
  const { historyEntries, historyCalls, keptResponses } = getPreferences()
  return { entries: historyEntries, calls: historyCalls, responses: keptResponses, bytes: HISTORY_BYTES, keptBytes: KEPT_BODY_BYTES }
}

const NO_VARIABLES = new Map()

const targetOfResponse = (response) => targetOf(shownUrl(response.request?.url ?? response.url, NO_VARIABLES, null))

export const historyCallOf = (response, at, kept) => (
  callFromResponse(response, httpStatusOf(response), Boolean(response.error) && !response.statusCode, at, { ...targetOfResponse(response), ...kept })
)

function keptRecordOf(response, request, limits) {
  const kept = omit(response, 'sent', 'timeline')
  const bodyOmitted = (kept.body || '').length > limits.bodyBytes
  return { request: { ...request, examples: '' }, response: bodyOmitted ? { ...omit(kept, 'original'), body: '' } : kept, bodyOmitted }
}

export function createKeptResponses(backend, heldIds) {
  const archive = backend.responses
  const reads = new Map()
  let pruneTimer = 0
  let collecting = null
  let isFailureShown = false

  function reportFailure(error) {
    if (isFailureShown) return
    isFailureShown = true
    store().showNotice(DATA_TEXT.responsesNotKept(messageOf(error)), null, null, true)
  }

  async function keep(response, request) {
    if (!archive || !getPreferences().keepResponses) return ''
    const limits = keptLimits()
    try {
      return await archive.keep(keptRecordOf(response, request, limits), limits)
    } catch (error) {
      reportFailure(error)
      return ''
    }
  }

  function read(id) {
    if (!reads.has(id)) {
      const reading = archive.read(id)
      reading.catch(() => reads.delete(id))
      reads.set(id, reading)
      if (reads.size > READ_CACHE_SIZE) reads.delete(reads.keys().next().value)
    }
    return reads.get(id)
  }

  async function prune(everything = false) {
    if (!archive || !store().hydrated) return
    const kept = [...keptResponseIds(store().requestHistory), ...heldIds()]
    if (kept.length === 0 && !everything) return
    for (const id of reads.keys()) if (!kept.includes(id)) reads.delete(id)
    await archive.prune(kept, everything).catch(() => {})
  }

  function schedulePrune() {
    clearTimeout(pruneTimer)
    pruneTimer = setTimeout(prune, PRUNE_DELAY_MS)
  }

  async function adoptCollected() {
    const records = await archive.collect(keptLimits()).catch(reportFailure)
    const limits = historyLimits()
    for (const record of records || []) {
      const request = withoutActiveContent(normalizeRequest(record.request))
      store().addToHistory({ ...request, examples: '' }, historyCallOf(record.response, record.at, { responseId: record.id, source: record.source }), limits)
    }
  }

  function collect() {
    if (collecting || !archive?.collect || !getPreferences().keepResponses || !store().hydrated || document.visibilityState !== 'visible') return collecting
    collecting = adoptCollected().finally(() => {
      collecting = null
    })
    return collecting
  }

  function start() {
    const stopWatching = useAppStore.subscribe((state, previous) => {
      if (state.requestHistory !== previous.requestHistory || state.notice !== previous.notice || state.hydrated !== previous.hydrated) schedulePrune()
      if (state.hydrated && !previous.hydrated) collect()
    })
    const timer = archive?.collect ? setInterval(collect, COLLECT_INTERVAL_MS) : 0
    document.addEventListener('visibilitychange', collect)
    collect()
    return () => {
      stopWatching()
      clearInterval(timer)
      clearTimeout(pruneTimer)
      document.removeEventListener('visibilitychange', collect)
    }
  }

  return { keep, read, prune, start }
}
