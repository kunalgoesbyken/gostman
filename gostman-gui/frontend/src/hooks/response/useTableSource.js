import { useEffect, useMemo, useState } from 'react'
import { directSource, workerSource } from '../../lib/json/tableSource'

const NO_LISTS = []

export function useTableSource(text, isJson, isLarge) {
  const direct = useMemo(() => (isJson && !isLarge ? directSource(text) : null), [text, isJson, isLarge])
  const worker = useMemo(() => (isJson && isLarge ? workerSource(text) : null), [text, isJson, isLarge])
  const [settled, setSettled] = useState({ source: null, lists: NO_LISTS })

  useEffect(() => {
    if (!worker) return undefined
    let isLive = true
    worker.readLists().then(
      (lists) => isLive && setSettled({ source: worker, lists }),
      () => isLive && setSettled({ source: worker, lists: NO_LISTS }),
    )
    return () => {
      isLive = false
    }
  }, [worker])

  const source = direct ?? worker
  const lists = direct ? direct.lists : settled.source === worker ? settled.lists : NO_LISTS
  return useMemo(() => ({ source, lists }), [source, lists])
}
