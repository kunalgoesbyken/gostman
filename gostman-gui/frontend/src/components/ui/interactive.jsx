import * as React from "react"
import { cn } from "../../lib/utils"

export const HOVER_FILL = "hover:bg-accent"
export const HOVER = "hover:bg-accent hover:text-foreground"
export const HOVER_FILL_ENABLED = "enabled:hover:bg-accent"
export const HOVER_TEXT = "hover:text-foreground"
export const MUTED_LINK = `text-muted-foreground ${HOVER_TEXT}`
export const HOVER_NESTED = "group-hover:hover:bg-foreground/10"
export const HIGHLIGHT = "bg-accent text-foreground"
export const SELECTED = "relative bg-accent text-foreground before:absolute before:inset-y-0 before:start-0 before:w-0.5 before:bg-primary"
export const TEXT_LINK = "text-primary underline-offset-2 hover:underline"
export const LINK_BUTTON = `font-medium ${TEXT_LINK}`

export const rowClass = (isSelected, isMuted = true) => (isSelected ? SELECTED : cn(isMuted && "text-muted-foreground", HOVER))

const RowButton = React.forwardRef(({ selected = false, muted = true, type = "button", className, ...props }, ref) => (
  <button ref={ref} type={type} className={cn("flex w-full items-center text-start", rowClass(selected, muted), className)} {...props} />
))
RowButton.displayName = "RowButton"

export { RowButton }
