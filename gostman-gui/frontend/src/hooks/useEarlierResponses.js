import { useEffect, useMemo, useState } from 'react'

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

export function useEarlierResponses({ tabId, history, calls, response, loading, preferredKey, onReadKept }) {
  const [chosenKey, setChosenKey] = useState(null)
  const [loaded, setLoaded] = useState(null)
  const keptCalls = onReadKept ? calls : NO_CALLS
  const choices = useMemo(() => choicesOf(history, keptCalls, response), [history, keptCalls, response])
  const latestEntry = history.find((entry) => entry.response === response)
  const isChoice = (key) => choices.some((candidate) => candidate.key === key)
  const activeKey = isChoice(chosenKey) ? chosenKey : (response || loading ? null : choices[0]?.key ?? null)
  const choice = choices.find((candidate) => candidate.key === activeKey) || null
  const readId = choice?.call ? choice.call.responseId : ''

  useEffect(() => setChosenKey(null), [response, tabId])

  useEffect(() => {
    if (preferredKey?.key) setChosenKey(preferredKey.key)
  }, [preferredKey])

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
  return { choices, past, isChosen: activeKey !== null && activeKey === chosenKey, latestEntry, choose: setChosenKey }
}
