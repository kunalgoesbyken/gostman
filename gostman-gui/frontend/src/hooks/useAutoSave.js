import { useCallback, useEffect, useRef } from "react"
import { clearSaveFailure, hasSaveFailure, registerRetry, reportSaveFailure } from "../lib/storage/saveHealth"
import { messageOf } from "../lib/response/responseError"

const NOT_TRACKED = Symbol("not-tracked")
const NOT_SAVED = Symbol("not-saved")
const RETRY_AFTER_CHANGE_MS = 2000
const RETRY_FIRST_MS = 5000
const RETRY_LAST_MS = 60000

const retryDelay = (failures) => Math.min(RETRY_LAST_MS, RETRY_FIRST_MS * 2 ** (failures - 1))

export function useAutoSave(name, value, save, delayMs = 0) {
  const saved = useRef(NOT_TRACKED)
  const latest = useRef(value)
  const failures = useRef(0)
  const timer = useRef(0)
  const queue = useRef(Promise.resolve())
  const isLive = useRef(true)
  const attemptRef = useRef(null)
  latest.current = value

  const flush = useCallback(() => {
    queue.current = queue.current.then(() => attemptRef.current())
    return queue.current
  }, [])

  const schedule = useCallback((ms) => {
    clearTimeout(timer.current)
    if (isLive.current) timer.current = setTimeout(flush, ms)
  }, [flush])

  attemptRef.current = async () => {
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
