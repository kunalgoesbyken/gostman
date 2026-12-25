import { useCallback } from 'react'
import { useLatest } from './useLatest'

export function useStableCallback(callback) {
  const latest = useLatest(callback)
  return useCallback((...args) => latest.current?.(...args), [latest])
}
