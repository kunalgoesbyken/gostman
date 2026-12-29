import { useCallback, useMemo } from 'react'
import { BINARY_DONE } from './useBinaryBody'
import { useMatches } from './useOffThreadText'
import { useStateFor } from '../useStateFor'
import { useDebouncedValue } from '../useDebouncedValue'
import { isFormat } from '../../lib/binary/formats'
import { isTextView, searchTextOf } from '../../lib/response/bodyViews'
import { SEARCH_DEBOUNCE_MS, stepIndex } from '../../lib/response/responseSearch'

const isSearchable = (view, binary) => isTextView(view) && (!isFormat(view) || binary.status === BINARY_DONE)

export function useBodySearch({ response, showsBody, body, filtered, containerRef }) {
  const { view, binary, hasBody, rawText, xml, formatted, json } = body
  const [isOpen, setIsOpen] = useStateFor([response], false)
  const [query, setQuery] = useStateFor([response], '')
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS)
  const [matchIndex, setMatchIndex] = useStateFor([debouncedQuery, view, filtered], 0)
  const canSearch = showsBody && hasBody && isSearchable(view, binary)
  const isSearching = isOpen && canSearch && debouncedQuery !== ''
  const searchText = useMemo(
    () => (isSearching ? searchTextOf({ view, binaryText: binary.text, rawText, xml, formattedText: formatted.text, json }, filtered) : ''),
    [isSearching, view, binary.text, rawText, xml, formatted.text, json, filtered],
  )
  const { matches, isPending: isCounting } = useMatches(searchText, debouncedQuery)
  const activeMatch = Math.min(matchIndex, Math.max(matches.length - 1, 0))
  const highlight = isSearching ? { matches, length: debouncedQuery.length, index: activeMatch } : null

  const step = useCallback((direction) => setMatchIndex(stepIndex(activeMatch, matches.length, direction)), [setMatchIndex, activeMatch, matches.length])
  const close = useCallback(() => {
    setIsOpen(false)
    setQuery('')
    containerRef.current?.focus()
  }, [setIsOpen, setQuery, containerRef])
  const open = useCallback(() => setIsOpen(true), [setIsOpen])
  const handleKeyDown = (event) => {
    if (!canSearch || !(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 'f') return
    event.preventDefault()
    open()
  }

  return { isOpen, canSearch, query, setQuery, activeMatch, matches, isCounting, highlight, step, open, close, toggle: isOpen ? close : open, handleKeyDown }
}
