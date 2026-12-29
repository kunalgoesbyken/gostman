import { useState, useEffect, useRef, useCallback } from 'react'
import { BLOCK_AXIS, clamp, defaultResponseShare, forgetResponseShare, INLINE_AXIS, rememberResponseShare, rememberedResponseShare } from "../../lib/shell/layout"
import { isRtl } from "../../lib/shell/direction"
import { PRIMARY_BUTTON } from "../usePointerDrag"
import { useIsCompactViewport } from "../useCompactViewport"

const KEY_SHARE_STEP = 5

const KEY_SHARE_SIGNS = { [BLOCK_AXIS]: { ArrowUp: 1, ArrowDown: -1 }, [INLINE_AXIS]: { ArrowLeft: 1, ArrowRight: -1 } }

export const isInline = (axis) => axis === INLINE_AXIS

const growthSign = (axis) => (isInline(axis) && isRtl() ? -1 : 1)

const sizeOf = (axis, element) => element.getBoundingClientRect()[isInline(axis) ? 'width' : 'height']

const pointerOffset = (axis, event) => (isInline(axis) ? event.clientX : event.clientY)

const minimumOf = (axis, element) => parseFloat(getComputedStyle(element)[isInline(axis) ? 'minWidth' : 'minHeight']) || 0

const requestFloor = (axis, split) => minimumOf(axis, split.firstElementChild)

function sizeLimits(axis, panel) {
  const split = panel.parentElement
  const available = sizeOf(axis, split)
  const lowest = minimumOf(axis, panel)
  const handle = sizeOf(axis, panel.previousElementSibling)
  return { available, lowest, highest: Math.max(lowest, available - handle - requestFloor(axis, split)) }
}

const rememberedShares = () => ({ [BLOCK_AXIS]: rememberedResponseShare(BLOCK_AXIS), [INLINE_AXIS]: rememberedResponseShare(INLINE_AXIS) })

const isSideBySide = (panel) => getComputedStyle(panel.parentElement).flexDirection.startsWith('row')

function useSplitAxis(panelRef, docked) {
  const [axis, setAxis] = useState(BLOCK_AXIS)
  const [available, setAvailable] = useState(0)

  useEffect(() => {
    const panel = panelRef.current
    if (docked || !panel) return undefined
    const update = () => {
      setAxis(isSideBySide(panel) ? INLINE_AXIS : BLOCK_AXIS)
      setAvailable(panel.parentElement.clientHeight)
    }
    const observer = new ResizeObserver(update)
    observer.observe(panel)
    observer.observe(panel.parentElement)
    update()
    return () => observer.disconnect()
  }, [panelRef, docked])

  return { axis, available }
}

export function usePanelResize(docked) {
  const [shares, setShares] = useState(rememberedShares)
  const [isDragging, setIsDragging] = useState(false)
  const containerRef = useRef(null)
  const { axis, available } = useSplitAxis(containerRef, docked)
  const isCompact = useIsCompactViewport()
  const panelShare = shares[axis] ?? defaultResponseShare(axis, available, isCompact)

  const showShare = useCallback((share) => setShares((current) => ({ ...current, [axis]: share })), [axis])

  const keepShare = useCallback((share) => {
    showShare(share)
    rememberResponseShare(axis, share)
  }, [axis, showShare])

  const startDrag = useCallback((event) => {
    if (event.button !== PRIMARY_BUTTON) return
    event.preventDefault()
    const handle = event.currentTarget
    handle.setPointerCapture(event.pointerId)
    const { available, lowest, highest } = sizeLimits(axis, containerRef.current)
    const start = pointerOffset(axis, event)
    const startSize = sizeOf(axis, containerRef.current)
    const sign = growthSign(axis)
    let share = (startSize / available) * 100
    setIsDragging(true)

    const handleMove = (moveEvent) => {
      const size = clamp(startSize + sign * (start - pointerOffset(axis, moveEvent)), lowest, highest)
      share = (size / available) * 100
      showShare(share)
    }

    const handleEnd = () => {
      setIsDragging(false)
      rememberResponseShare(axis, share)
      handle.removeEventListener('pointermove', handleMove)
      handle.removeEventListener('lostpointercapture', handleEnd)
    }

    handle.addEventListener('pointermove', handleMove)
    handle.addEventListener('lostpointercapture', handleEnd)
  }, [axis, showShare])

  const resetSize = useCallback(() => {
    showShare(null)
    forgetResponseShare(axis)
  }, [axis, showShare])

  const nudgeSize = (event) => {
    const sign = KEY_SHARE_SIGNS[axis][event.key]
    if (!sign) return
    event.preventDefault()
    const { available, lowest, highest } = sizeLimits(axis, containerRef.current)
    keepShare(clamp(panelShare + sign * growthSign(axis) * KEY_SHARE_STEP, (lowest / available) * 100, (highest / available) * 100))
  }

  return { containerRef, axis, panelShare, isDragging, startDrag, resetSize, nudgeSize }
}
