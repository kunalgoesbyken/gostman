import { useCallback, useEffect, useMemo, useState } from 'react'

const NO_CALLS = []

const newestFirst = (first, second) => second.at - first.at

function choicesOf(history, calls, response) {
  const inMemory = new Set(history.map((entry) => entry.responseId).filter(Boolean))
  const memory = history.filter((entry) => entry.response !== response).map((entry) => ({ ...entry, key: entry.responseId || `memory-${entry.at}` }))
  const kept = calls
    .filter((call) => call.responseId && !inMemory.has(call.responseId))
    .map((call) => ({ key: call.responseId, at: Date.parse(call.at), call, source: call.source }))
  return [...memory, ...kept].sort(newestFirst)
}

const readEntry = async (candidate, onReadKept) => {
  if (candidate.response) return candidate
  const record = await onReadKept(candidate.call.responseId)
  return record?.response ? { at: candidate.at, source: candidate.source, response: record.response, request: record.request || null } : null
}

function comparisonOf({ latestEntry, choices, past, response, loading, onReadKept }) {
  if (loading || (response && !latestEntry)) return null
  const candidates = latestEntry ? [latestEntry, ...choices] : choices
  const shownIndex = past ? candidates.findIndex((candidate) => candidate.key === past.key) : (latestEntry ? 0 : -1)
  if (candidates.length < 2 || shownIndex < 0) return null
  const isLatestShown = shownIndex === 0
  const [latest, earlier] = [candidates[0], candidates[isLatestShown ? 1 : shownIndex]]
  return { isLatestShown, read: () => Promise.all([readEntry(earlier, onReadKept), readEntry(latest, onReadKept)]).catch(() => []) }
}

const settledPick = (held, { response, tabId, preferredKey }) => {
  const isReset = held.response !== response || held.tabId !== tabId
  const isPreferred = held.preferred !== preferredKey && Boolean(preferredKey?.key)
  if (!isReset && held.preferred === preferredKey) return held
  return { response, tabId, preferred: preferredKey, key: isPreferred ? preferredKey.key : (isReset ? null : held.key) }
}

export function useEarlierResponses({ tabId, history, calls, response, loading, receiving, preferredKey, onReadKept }) {
  const [held, setHeld] = useState({ response, tabId, preferred: preferredKey, key: preferredKey?.key || null })
  const [loaded, setLoaded] = useState(null)
  const settled = settledPick(held, { response, tabId, preferredKey })
  if (settled !== held) setHeld(settled)
  const chosenKey = settled.key
  const choose = useCallback((key) => setHeld((current) => ({ ...current, key })), [])
  const keptCalls = onReadKept ? calls : NO_CALLS
  const choices = useMemo(() => choicesOf(history, keptCalls, response), [history, keptCalls, response])
  const latestEntry = history.find((entry) => entry.response === response)
  const isChoice = (key) => choices.some((candidate) => candidate.key === key)
  const activeKey = isChoice(chosenKey) ? chosenKey : (response || loading ? null : choices[0]?.key ?? null)
  const choice = choices.find((candidate) => candidate.key === activeKey) || null
  const readId = choice?.call ? choice.call.responseId : ''

  useEffect(() => {
    if (!readId) return undefined
    let isCurrent = true
    onReadKept(readId).then(
      (record) => isCurrent && setLoaded({ key: readId, response: record.response, bodyOmitted: record.bodyOmitted === true, request: record.request || null }),
      () => isCurrent && setLoaded({ key: readId, response: null, gone: true }),
    )
    return () => {
      isCurrent = false
    }
  }, [readId, onReadKept])

  const pending = { response: null, pending: true }
  const past = choice?.call ? { ...choice, ...(loaded?.key === readId ? loaded : pending) } : choice
  const comparison = comparisonOf({ latestEntry, choices, past, response, loading, onReadKept })
  const arriving = loading ? receiving : null
  const shown = arriving ?? (loading ? null : past ? past.response : response)
  return { choices, past, isChosen: activeKey !== null && activeKey === chosenKey, latestEntry, comparison, choose, arriving, shown }
}
