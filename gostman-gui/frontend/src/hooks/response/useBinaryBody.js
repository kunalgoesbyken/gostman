import { useEffect, useState } from 'react'
import { bodyBytes } from '../../lib/response/response'
import { DECODE_TIMEOUT_MS, MAX_DECODE_BYTES } from '../../lib/binary/limits'
import { isFormat } from '../../lib/binary/formats'
import { SECOND_MS } from '../../lib/time'

const BINARY_IDLE = 'idle'
const BINARY_WORKING = 'working'
export const BINARY_DONE = 'done'
export const BINARY_FAILED = 'failed'
export const BINARY_TOO_LARGE = 'tooLarge'
export const BINARY_TIMED_OUT = 'timedOut'

const IDLE = { status: BINARY_IDLE }
const WORKING = { status: BINARY_WORKING }

const needsBytes = (view) => view === 'hex' || isFormat(view)

async function read(response, view) {
  const bytes = bodyBytes(response)
  if (view === 'hex') return { status: BINARY_DONE, bytes }
  if (bytes.length > MAX_DECODE_BYTES) return { status: BINARY_TOO_LARGE, bytes }
  const { TIMED_OUT, decodeInWorker } = await import('../../lib/binary/decodeTask')
  try {
    return { status: BINARY_DONE, bytes, text: await decodeInWorker(view, bytes) }
  } catch (error) {
    if (error.message === TIMED_OUT) return { status: BINARY_TIMED_OUT, seconds: DECODE_TIMEOUT_MS / SECOND_MS }
    throw error
  }
}

export function useBinaryBody(response, view) {
  const [settled, setSettled] = useState(null)
  const wanted = Boolean(response) && needsBytes(view)

  useEffect(() => {
    if (!wanted) return undefined
    let current = true
    const settle = (result) => current && setSettled({ response, view, result })
    read(response, view).then(settle, (error) => settle({ status: BINARY_FAILED, reason: error.message }))
    return () => {
      current = false
    }
  }, [response, view, wanted])

  if (!wanted) return IDLE
  return settled?.response === response && settled.view === view ? settled.result : WORKING
}
