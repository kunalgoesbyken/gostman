import { useCallback, useLayoutEffect, useState, useSyncExternalStore } from "react"
import { cn } from "../../lib/utils"

export const LIST_ROW_HEIGHT_PX = 28

const OVERSCAN_ROWS = 8

export function scrollIndexIntoView(container, index, rowHeight, headerHeight = 0) {
  const top = index * rowHeight
  if (top < container.scrollTop) container.scrollTop = top
  else if (top + rowHeight + headerHeight > container.scrollTop + container.clientHeight) container.scrollTop = top + rowHeight + headerHeight - container.clientHeight
}

function useScrolledRows(container, rowHeight) {
  const subscribe = useCallback((notify) => {
    if (!container) return () => {}
    container.addEventListener("scroll", notify)
    return () => container.removeEventListener("scroll", notify)
  }, [container])
  return useSyncExternalStore(subscribe, () => (container ? Math.floor(container.scrollTop / rowHeight) : 0))
}

export function VirtualList({ items, rowHeight, renderRow, className, scrollRef, header, pinnedIndex = -1, ...props }) {
  const [container, setContainer] = useState(null)
  const [viewportHeight, setViewportHeight] = useState(0)
  const scrolledRows = useScrolledRows(container, rowHeight)

  const attach = useCallback((node) => {
    setContainer(node)
    if (scrollRef) scrollRef.current = node
  }, [scrollRef])

  useLayoutEffect(() => {
    if (!container) return undefined
    const measure = () => setViewportHeight(container.clientHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    return () => observer.disconnect()
  }, [container])

  const totalHeight = items.length * rowHeight
  const visibleTop = Math.min(scrolledRows * rowHeight, Math.max(0, totalHeight - viewportHeight))
  const first = Math.max(0, Math.floor(visibleTop / rowHeight) - OVERSCAN_ROWS)
  const last = Math.min(items.length, Math.ceil((visibleTop + viewportHeight) / rowHeight) + OVERSCAN_ROWS)
  const isPinnedHidden = pinnedIndex >= 0 && pinnedIndex < items.length && (pinnedIndex < first || pinnedIndex >= last)

  return (
    <div
      ref={attach}
      className={cn("overflow-y-auto", className)}
      {...props}
    >
      {header}
      <div role="presentation" className="relative" style={{ height: totalHeight, paddingTop: first * rowHeight }}>
        {items.slice(first, last).map(renderRow)}
        {isPinnedHidden && (
          <div role="presentation" className="absolute inset-x-0" style={{ top: pinnedIndex * rowHeight }}>
            {renderRow(items[pinnedIndex])}
          </div>
        )}
      </div>
    </div>
  )
}
