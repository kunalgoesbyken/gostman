const flushers = new Set()

const EDIT_KEYS = ['Backspace', 'Delete', 'Enter']

export const isPlainEdit = (event) => !event.ctrlKey && !event.metaKey && !event.altKey && (event.key.length === 1 || EDIT_KEYS.includes(event.key))

export function flushPendingEdits() {
  flushers.forEach((flush) => flush())
}

const flushOnKey = (event) => {
  if (!isPlainEdit(event)) flushPendingEdits()
}

const flushWhenHidden = () => {
  if (document.visibilityState === 'hidden') flushPendingEdits()
}

const LISTENERS = [
  ['keydown', flushOnKey],
  ['pointerdown', flushPendingEdits],
  ['focusout', flushPendingEdits],
  ['pagehide', flushPendingEdits],
  ['visibilitychange', flushWhenHidden],
]

const setListeners = (add) => LISTENERS.forEach(([type, listener]) => (add ? window.addEventListener(type, listener, true) : window.removeEventListener(type, listener, true)))

export function registerEditFlush(flush) {
  if (flushers.size === 0) setListeners(true)
  flushers.add(flush)
  return () => {
    flushers.delete(flush)
    if (flushers.size === 0) setListeners(false)
  }
}
