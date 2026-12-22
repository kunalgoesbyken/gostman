import { create } from 'zustand'

export const ENTRY_SENT = 'sent'
export const ENTRY_RECEIVED = 'received'
export const ENTRY_INFO = 'info'
export const ENTRY_ERROR = 'error'
export const ENTRY_WARNING = 'warning'

export const LOG_LIMIT = 1000

const TEXT_LIMIT = 10_000
const BINARY_PREVIEW_BYTES = 64
const FLUSH_DELAY_MS = 50
const HIGH_SURROGATE_START = 0xd800
const HIGH_SURROGATE_END = 0xdbff

let entrySequence = 0

function clippedText(text) {
  const lastCode = text.charCodeAt(TEXT_LIMIT - 1)
  const splitsSurrogatePair = lastCode >= HIGH_SURROGATE_START && lastCode <= HIGH_SURROGATE_END
  return text.slice(0, splitsSurrogatePair ? TEXT_LIMIT - 1 : TEXT_LIMIT)
}

export function textEntry(kind, text) {
  if (text.length <= TEXT_LIMIT) return { kind, text }
  return { kind, text: clippedText(text), fullLength: text.length }
}

export function binaryEntry(bytes) {
  const shown = Array.from(bytes.subarray(0, BINARY_PREVIEW_BYTES), (byte) => byte.toString(16).padStart(2, '0'))
  const preview = bytes.length > shown.length ? [...shown, '…'] : shown
  return { kind: ENTRY_RECEIVED, text: preview.join(' '), byteCount: bytes.length }
}

export function createSessionLog(idleFields) {
  const idle = { entries: [], dropped: 0, ...idleFields }
  const useStore = create(() => ({ sessions: {} }))
  const queued = new Map()
  let flushTimer = null

  const select = (tabId) => (state) => state.sessions[tabId] || idle
  const sessionOf = (tabId) => select(tabId)(useStore.getState())

  function patch(tabId, update) {
    useStore.setState((state) => {
      const session = state.sessions[tabId] || idle
      return { sessions: { ...state.sessions, [tabId]: { ...session, ...update(session) } } }
    })
  }

  function appended(session, added) {
    const entries = [...session.entries, ...added]
    const overflow = Math.max(0, entries.length - LOG_LIMIT)
    return { entries: entries.slice(overflow), dropped: session.dropped + overflow }
  }

  function flush() {
    flushTimer = null
    for (const [tabId, added] of queued) patch(tabId, (session) => appended(session, added))
    queued.clear()
  }

  function log(tabId, entry) {
    entrySequence += 1
    const waiting = queued.get(tabId) || []
    waiting.push({ time: Date.now(), ...entry, id: entrySequence })
    queued.set(tabId, waiting)
    flushTimer ??= setTimeout(flush, FLUSH_DELAY_MS)
  }

  const addDropped = (tabId, count) => patch(tabId, (session) => ({ dropped: session.dropped + count }))

  function clear(tabId) {
    queued.delete(tabId)
    patch(tabId, () => ({ entries: [], dropped: 0 }))
  }

  function drop(tabId) {
    queued.delete(tabId)
    useStore.setState((state) => {
      const { [tabId]: removed, ...sessions } = state.sessions
      return { sessions }
    })
  }

  return { useStore, select, sessionOf, patch, log, addDropped, clear, drop }
}
