import { whenIdle, whenLoadedAndIdle } from "./idle.js"

export const ROUTE_PREFETCH_ID = "route-prefetch"
export const EDITOR_PREFETCH_ID = "editor-prefetch"

function releasePrefetchLinks(id) {
  const template = document.getElementById(id)
  if (!template) return false
  document.head.append(template.content)
  template.remove()
  return true
}

const INTENT_EVENTS = ["pointerover", "focusin", "touchstart"]

export const ROUTE_INTENT = { "data-route-intent": true }

const isFastConnection = () => {
  const connection = navigator.connection
  return !connection || (!connection.saveData && connection.effectiveType === "4g")
}

function onIntent(task) {
  const listener = (event) => {
    if (!(event.target instanceof Element) || !event.target.closest("[data-route-intent]")) return
    stop()
    task()
  }
  const stop = () => INTENT_EVENTS.forEach((type) => document.removeEventListener(type, listener, true))
  INTENT_EVENTS.forEach((type) => document.addEventListener(type, listener, { capture: true, passive: true }))
  return stop
}

export function prefetchRoutes() {
  const release = () => releasePrefetchLinks(ROUTE_PREFETCH_ID)
  return isFastConnection() ? whenLoadedAndIdle(release) : onIntent(release)
}

export const prefetchEditorWhenIdle = (load) =>
  whenIdle(() => {
    if (!releasePrefetchLinks(EDITOR_PREFETCH_ID)) load()
  })
