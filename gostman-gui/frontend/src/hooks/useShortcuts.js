import { useEffect } from "react"
import { isApplePlatform, isDesktopApp } from "../lib/shell/platform"
import { usePreferences } from "../lib/appearance/preferences"
import { activeShortcuts, matchesBinding, shortcutLabelFor } from "../lib/shell/shortcuts"
import { hasModal, isInWindow } from "../lib/shell/windowLayers"

const isInEditor = (target) => target instanceof Element && Boolean(target.closest('.cm-editor'))

const isCommentChord = (event, isApple) => (
  (isApple ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey)
  && !event.altKey
  && !event.shiftKey
  && event.key === '/'
)

export function useShortcutLabel(id) {
  return shortcutLabelFor(id, usePreferences().shortcuts)
}

export function useShortcuts(handlers, isEnabled) {
  const { shortcuts } = usePreferences()

  useEffect(() => {
    if (!isEnabled) return undefined

    const bindings = activeShortcuts(isDesktopApp(), shortcuts)
    const isApple = isApplePlatform()

    const handleKeyDown = (event) => {
      if (hasModal() || isInWindow(event.target)) return
      const match = bindings.find(({ binding }) => matchesBinding(binding, event, isApple))
      const run = match && handlers[match.shortcut.id]
      if (!run) return
      if (isInEditor(event.target) && (match.shortcut.id === 'shortcutsHelp' || isCommentChord(event, isApple))) return
      event.preventDefault()
      run(match.shortcut.position)
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [handlers, isEnabled, shortcuts])
}
