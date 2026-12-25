import { useEffect, useMemo, useState } from 'react'
import { breakRowsInWorker, findMatchesInWorker } from '../../lib/json/textTasks'
import { LARGE_BODY_CHARS } from '../../lib/response/largeText'
import { findMatches } from '../../lib/response/textSearch'

const NO_MATCHES = []
const SETTLED_NOTHING = { text: null, query: null, matches: NO_MATCHES }

export function useMatches(text, query) {
  const isLarge = text.length > LARGE_BODY_CHARS && query !== ''
  const direct = useMemo(() => (isLarge ? NO_MATCHES : findMatches(text, query)), [isLarge, text, query])
  const [settled, setSettled] = useState(SETTLED_NOTHING)

  useEffect(() => {
    if (!isLarge) return undefined
    let isLive = true
    const settle = (matches) => isLive && matches && setSettled({ text, query, matches })
    findMatchesInWorker(text, query).then(settle, () => settle(NO_MATCHES))
    return () => {
      isLive = false
    }
  }, [isLarge, text, query])

  if (!isLarge) return { matches: direct, isPending: false }
  const isCurrent = settled.text === text && settled.query === query
  return { matches: isCurrent ? settled.matches : NO_MATCHES, isPending: !isCurrent }
}

export function useRows(text, columns) {
  const [settled, setSettled] = useState({ text: null, rows: null })

  useEffect(() => {
    if (!columns) return undefined
    let isLive = true
    breakRowsInWorker(text, columns).then(
      (rows) => isLive && rows && setSettled({ text, rows }),
      () => undefined,
    )
    return () => {
      isLive = false
    }
  }, [text, columns])

  return settled.text === text ? settled.rows : null
}
