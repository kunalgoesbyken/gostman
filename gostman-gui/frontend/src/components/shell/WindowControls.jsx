import { Copy, Minus, Square, X } from "lucide-react"
import { cn } from "../../lib/utils"
import { useIsMaximised } from "../../hooks/useIsMaximised"
import { windowControls } from "../../lib/shell/windowControls"
import { APP_TEXT } from "../../lib/appText"
import { DIALOG_TEXT } from "../../lib/shell/dialogText"

const BUTTON_CLASS = "inline-flex h-full w-11 items-center justify-center text-muted-foreground transition-colors hover:bg-accent hover:text-foreground [&_svg]:size-3.5"
const NO_DRAG = { "--wails-draggable": "no-drag" }

export function WindowControls() {
  const isMaximised = useIsMaximised()

  const maximiseLabel = isMaximised ? APP_TEXT.window.restore : APP_TEXT.window.maximize

  return (
    <div className="-me-3 flex h-full shrink-0 items-stretch" style={NO_DRAG}>
      <button type="button" aria-label={APP_TEXT.window.minimize} title={APP_TEXT.window.minimize} className={BUTTON_CLASS} onClick={windowControls.minimise}>
        <Minus />
      </button>
      <button
        type="button"
        aria-label={maximiseLabel}
        title={maximiseLabel}
        className={BUTTON_CLASS}
        onClick={windowControls.toggleMaximise}
      >
        {isMaximised ? <Copy className="-scale-x-100" /> : <Square />}
      </button>
      <button
        type="button"
        aria-label={DIALOG_TEXT.close}
        title={DIALOG_TEXT.close}
        className={cn(BUTTON_CLASS, "hover:bg-destructive hover:text-destructive-foreground")}
        onClick={windowControls.close}
      >
        <X />
      </button>
    </div>
  )
}
