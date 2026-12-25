import { useCallback, useEffect, useRef } from "react"
import { useLatest } from "./useLatest"
import { RETRY_AFTER_CHANGE_MS, clearSaveFailure, hasSaveFailure, registerRetry, reportSaveFailure, retryDelay } from "../lib/storage/saveHealth"
import { messageOf } from "../lib/response/responseError"

const NOT_TRACKED = Symbol("not-tracked")
const NOT_SAVED = Symbol("not-saved")

export function useAutoSave(name, value, save, delayMs = 0) {
  const saved = useRef(NOT_TRACKED)
  const latest = useLatest(value)
  const failures = useRef(0)
  const timer = useRef(0)
  const queue = useRef(Promise.resolve())
  const isLive = useRef(true)
  const attemptRef = useLatest(attempt)

  const flush = useCallback(() => {
    queue.current = queue.current.then(() => attemptRef.current())
    return queue.current
  }, [attemptRef])

  const schedule = useCallback((ms) => {
    clearTimeout(timer.current)
    if (isLive.current) timer.current = setTimeout(flush, ms)
  }, [flush])

  async function attempt() {
    const attempted = latest.current
    if (saved.current === attempted) return
    let result
    try {
      result = await save(attempted)
    } catch (error) {
      failures.current += 1
      reportSaveFailure(name, messageOf(error))
      schedule(retryDelay(failures.current))
      return
    }
    if (result === false) return
    saved.current = attempted
    failures.current = 0
    clearSaveFailure(name)
  }

  useEffect(() => {
    if (saved.current === NOT_TRACKED) {
      saved.current = hasSaveFailure(name) ? NOT_SAVED : value
      if (saved.current === value) return undefined
    }
    schedule(failures.current > 0 ? RETRY_AFTER_CHANGE_MS : delayMs)
    return () => clearTimeout(timer.current)
  }, [name, value, delayMs, schedule])

  useEffect(() => registerRetry(name, flush), [name, flush])

  useEffect(() => {
    isLive.current = true
    window.addEventListener("pagehide", flush)
    return () => {
      window.removeEventListener("pagehide", flush)
      isLive.current = false
      flush()
    }
  }, [flush])
}
