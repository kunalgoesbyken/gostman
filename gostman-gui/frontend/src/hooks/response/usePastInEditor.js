import { useEffect } from 'react'
import { useLatest } from '../useLatest'

export function usePastInEditor({ tabId, isChosen, past, onShowPast, onLeavePast }) {
  const pastKey = isChosen && past?.request && onShowPast ? past.key : null
  const latestPast = useLatest(past)

  useEffect(() => {
    if (!pastKey) return undefined
    onShowPast(tabId, latestPast.current)
    return () => onLeavePast(tabId)
  }, [tabId, pastKey, onShowPast, onLeavePast, latestPast])

  return pastKey !== null
}
