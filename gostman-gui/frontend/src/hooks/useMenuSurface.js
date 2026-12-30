import { useEffect } from "react"
import { CLOSING_KEYS, menuTargetIndex } from "../lib/tree/menuKeys"
import { isOpenMenuOpener } from "../lib/tree/menuOpener"
import { useFocusReturn } from "./useFocusReturn"

export function useMenuSurface(menuRef, onClose) {
  useFocusReturn()

  useEffect(() => {
    const closeWhenOutside = (event) => {
      if (menuRef.current.contains(event.target) || isOpenMenuOpener(event.target)) return
      onClose()
    }
    window.addEventListener("pointerdown", closeWhenOutside)
    window.addEventListener("resize", onClose)
    return () => {
      window.removeEventListener("pointerdown", closeWhenOutside)
      window.removeEventListener("resize", onClose)
    }
  }, [menuRef, onClose])

  return (event) => {
    if (CLOSING_KEYS.includes(event.key)) {
      event.preventDefault()
      event.stopPropagation()
      onClose()
      return
    }
    const buttons = Array.from(menuRef.current.querySelectorAll("button:not(:disabled)"))
    const next = menuTargetIndex(event.key, buttons.indexOf(document.activeElement), buttons.length)
    if (next < 0) return
    event.preventDefault()
    buttons[next]?.focus()
  }
}
