import { useMemo } from 'react'
import { useOffThreadFilter } from './useOffThreadJson'
import { useStateFor } from '../useStateFor'
import { useDebouncedValue } from '../useDebouncedValue'
import { requestDepth, responseDefaultDepth } from '../../lib/json/jsonDepth'
import { setFilterPath, useTreeView } from '../../lib/json/jsonTreeView'
import { SEARCH_DEBOUNCE_MS } from '../../lib/response/responseSearch'

export function useBodyFilter({ response, shown, tabId, method, jsonDepth, body, showsBody }) {
  const { json, text, canFormat, hasBody, view } = body
  const [isShown, setIsShown] = useStateFor([response], false)
  const defaultDepth = useMemo(() => responseDefaultDepth(method, json), [method, json])
  const baseDepth = requestDepth(jsonDepth, defaultDepth)
  const treeView = useTreeView(shown, tabId, jsonDepth, baseDepth)
  const path = treeView?.view.filterPath ?? ''
  const debouncedPath = useDebouncedValue(path, SEARCH_DEBOUNCE_MS, shown)
  const canFilter = json !== null || canFormat
  const filter = useOffThreadFilter(text, canFilter, debouncedPath, json !== null)
  const filtered = filter.active && !filter.error ? filter : null
  const hasFilterBar = showsBody && hasBody && view !== 'table' && canFilter
  return { treeView, defaultDepth, baseDepth, path, debouncedPath, error: filter.error, filtered, isShown, hasFilterBar, toggle: () => setIsShown(!isShown), setPath: (next) => setFilterPath(treeView, next) }
}
