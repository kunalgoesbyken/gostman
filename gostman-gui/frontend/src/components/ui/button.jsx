import * as React from "react"
import { cva } from "class-variance-authority"
import { cn } from "../../lib/utils"
import { HOVER, HOVER_FILL, HOVER_NESTED } from "./interactive"

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-md font-medium disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:outline-offset-2",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:outline-offset-2",
        outline: `border border-border bg-transparent ${HOVER_FILL} aria-pressed:border-input aria-pressed:bg-accent aria-pressed:text-foreground`,
        secondary: `bg-secondary text-secondary-foreground ${HOVER_FILL}`,
        ghost: `text-muted-foreground ${HOVER} ${HOVER_NESTED}`,
      },
      size: {
        sm: "h-7 gap-1.5 px-2.5 text-xs [&_svg]:size-3.5",
        default: "h-8 gap-1.5 px-3 text-xs [&_svg]:size-3.5",
        lg: "h-12 gap-2 px-6 text-sm [&_svg]:size-4",
        "icon-xs": "h-6 w-6 rounded [&_svg]:size-3.5",
        "icon-sm": "h-7 w-7 [&_svg]:size-3.5",
        icon: "h-8 w-8 [&_svg]:size-4",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

const Button = React.forwardRef(({ className, variant, size, type = "button", ...props }, ref) => (
  <button type={type} className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
))
Button.displayName = "Button"

export const ICON_ONLY_BELOW_MD = "max-md:w-8 max-md:shrink-0 max-md:px-0"
export const ICON_ONLY_BELOW_LG = "max-lg:w-8 max-lg:shrink-0 max-lg:px-0"
export const ICON_ONLY_BELOW_XL = "max-xl:w-8 max-xl:shrink-0 max-xl:px-0"

const MIRRORED = "rtl:[&_svg]:-scale-x-100"

const IconButton = React.forwardRef(({ label, icon: Icon, size = "icon-sm", variant = "ghost", mirrored, className, ...props }, ref) => (
  <Button ref={ref} size={size} variant={variant} aria-label={label} title={label} className={cn(mirrored && MIRRORED, className)} {...props}>
    <Icon />
  </Button>
))
IconButton.displayName = "IconButton"

export { Button, IconButton, buttonVariants }
