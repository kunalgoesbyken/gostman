const WINDOW_ATTRIBUTE = 'data-window'
const WINDOW_SELECTOR = `[${WINDOW_ATTRIBUTE}]`
const TRAY_ATTRIBUTE = 'data-tray-item'
const FIRST_WINDOW_LAYER = 31

let modals = []
let resumeFocus = null
const listeners = new Set()
let windowOrder = []
let minimizedOrder = []

const notify = () => listeners.forEach((listener) => listener())

export function holdModal(ref, details = {}) {
  const entry = { ref, ...details }
  modals = [...modals, entry]
  notify()
  return () => {
    const index = modals.indexOf(entry)
    if (index < 0) return
    resumeFocus = index > 0 && index === modals.length - 1 ? entry.opener ?? null : null
    modals = modals.filter((held) => held !== entry)
    notify()
  }
}

export const modalStack = () => modals

export const isTopModal = (ref) => modals[modals.length - 1]?.ref === ref

export const hasModal = () => modals.length > 0

export const hasOpenDialog = () => modals.length > 0 || frontWindow() !== undefined

const coversBelow = (entry) => entry.covers !== false

const indexOfRef = (ref) => modals.findIndex((entry) => entry.ref === ref)

export const isCovered = (ref) => {
  const index = indexOfRef(ref)
  return index >= 0 && modals.slice(index + 1).some(coversBelow)
}

export const parentOf = (ref) => {
  const index = indexOfRef(ref)
  const parent = index > 0 ? modals[index - 1] : null
  return parent?.labelOf ? parent : null
}

export function closeChainFrom(ref) {
  const index = indexOfRef(ref)
  if (index < 0) return
  for (const entry of modals.slice(0, index + 1).reverse()) entry.close?.()
}

export function takeResumeFocus() {
  const target = resumeFocus
  resumeFocus = null
  return target
}

export function subscribeToWindows(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const openWindows = () => windowOrder

export const minimizedWindows = () => minimizedOrder

export const windowLayer = (order, id) => FIRST_WINDOW_LAYER + Math.max(order.indexOf(id), 0)

const withoutWindow = (ids, id) => ids.filter((open) => open !== id)

const elementOf = (attribute, id) => document.querySelector(`[${attribute}="${id}"]`)

export const frontWindow = () => windowOrder.findLast((id) => !minimizedOrder.includes(id))

export function raiseWindow(id) {
  if (frontWindow() === id) return
  windowOrder = [...withoutWindow(windowOrder, id), id]
  minimizedOrder = withoutWindow(minimizedOrder, id)
  notify()
}

export function dropWindow(id) {
  windowOrder = withoutWindow(windowOrder, id)
  minimizedOrder = withoutWindow(minimizedOrder, id)
  notify()
}

export function minimizeWindow(id) {
  if (minimizedOrder.includes(id)) return
  if (elementOf(WINDOW_ATTRIBUTE, id)?.contains(document.activeElement)) elementOf(TRAY_ATTRIBUTE, id)?.focus()
  minimizedOrder = [...minimizedOrder, id]
  notify()
}

export function showWindow(id) {
  raiseWindow(id)
  const element = elementOf(WINDOW_ATTRIBUTE, id)
  if (element && !element.contains(document.activeElement)) element.focus()
}

export const windowProps = (id) => ({ [WINDOW_ATTRIBUTE]: id })

export const trayProps = (id) => ({ [TRAY_ATTRIBUTE]: id })

export const isInWindow = (target) => Boolean(target?.closest?.(WINDOW_SELECTOR))
