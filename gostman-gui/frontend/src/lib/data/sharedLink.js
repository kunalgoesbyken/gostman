import { watchFragment, withoutFragment } from './fragmentLink'
import { findShareReference } from './share'

const CLIENT_PATH = '/web'

const listeners = new Set()
let pending = ''

export const clientUrl = (origin) => `${origin}${CLIENT_PATH}`

function capture() {
  const reference = findShareReference(window.location.hash)
  if (reference === null) return
  withoutFragment()
  pending = reference
  listeners.forEach((notify) => notify())
}

export const watchSharedLinks = () => watchFragment(capture)

export function subscribeToSharedLink(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const pendingSharedLink = () => pending

export function forgetSharedLink() {
  pending = ''
  listeners.forEach((notify) => notify())
}
