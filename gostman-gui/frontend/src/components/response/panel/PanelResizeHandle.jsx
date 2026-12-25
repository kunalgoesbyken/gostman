import { RESPONSE_TEXT } from "../../../lib/response/responseText"
import { cn } from "../../../lib/utils"

export function PanelResizeHandle({ resize, isBeside }) {
  const { panelShare, isDragging, startDrag, nudgeSize, resetSize } = resize
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation={isBeside ? 'vertical' : 'horizontal'}
      aria-label={RESPONSE_TEXT.resize}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(panelShare)}
      title={isBeside ? RESPONSE_TEXT.resizeHintBeside : RESPONSE_TEXT.resizeHint}
      onPointerDown={startDrag}
      onKeyDown={nudgeSize}
      onDoubleClick={resetSize}
      className={cn(
        'relative shrink-0 touch-none border-border',
        isBeside ? 'z-10 w-1 cursor-col-resize border-s after:absolute after:inset-y-0 after:-inset-x-1' : 'h-1 cursor-row-resize border-t max-sm:after:absolute max-sm:after:inset-x-0 max-sm:after:-inset-y-2.5',
        isDragging ? 'bg-ring' : 'hover:bg-ring',
      )}
    />
  )
}
