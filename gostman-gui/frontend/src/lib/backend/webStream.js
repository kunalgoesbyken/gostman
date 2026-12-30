import { failureResponse } from '../response/response'
import { WEB_BACKEND_TEXT } from './webBackendText'
import { CANCELLED_ERROR, NETWORK_ERROR } from '../response/responseError'
import { failureKind, isTooLarge, reach, statusError } from './relayFetch'
import {
  END_CANCELLED, END_FAILED, MESSAGE_END, MESSAGE_OPEN, MESSAGE_RESPONSE, SSE_PROTOCOL,
} from '../realtime/sse'
import { JSON_TYPE } from '../request/bodyMime'

export const STREAM_CAP_SECONDS = 60

const LINE_BREAK = '\n'
const CLOSED = 'closed'

function splitLines(text, pending) {
  const parts = (pending.text + text).split(LINE_BREAK)
  pending.text = parts.pop()
  return parts.filter(Boolean)
}

async function readMessages(body, onMessages, track) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  const pending = { text: '' }
  for (;;) {
    const { done, value } = await reader.read()
    const text = done ? decoder.decode() : decoder.decode(value, { stream: true })
    const messages = splitLines(text, pending).map((line) => JSON.parse(line))
    track(messages)
    onMessages(messages.filter((message) => message.kind !== MESSAGE_RESPONSE))
    if (done) return
  }
}

function endOutcome(state, aborted, detail, kind = NETWORK_ERROR) {
  const ended = { kind: MESSAGE_END, reason: aborted ? END_CANCELLED : END_FAILED, detail }
  if (state.opened) {
    return { ended, response: { ...state.opened, protocol: SSE_PROTOCOL, durationMs: Date.now() - state.started } }
  }
  return { ended, response: aborted ? failureResponse(CANCELLED_ERROR, WEB_BACKEND_TEXT.cancelled) : failureResponse(kind, detail) }
}

export async function readLive(url, payload, live, signal) {
  let final = null
  const track = (messages) => messages.forEach((message) => {
    if (message.kind === MESSAGE_RESPONSE) final = message.response
  })
  try {
    const answer = await reach(url, {
      method: 'POST',
      headers: { 'Content-Type': JSON_TYPE },
      body: JSON.stringify(payload),
      signal,
    })
    if (isTooLarge(answer)) throw statusError(answer.status)
    if ((answer.headers.get('content-type') || '').includes(JSON_TYPE)) return await answer.json()
    if (!answer.ok) throw statusError(answer.status)
    await readMessages(answer.body, live.apply, track)
  } catch (error) {
    if (signal.aborted) return live.cutOff(END_CANCELLED) ?? failureResponse(CANCELLED_ERROR, WEB_BACKEND_TEXT.cancelled)
    return live.cutOff(CLOSED) ?? failureResponse(failureKind(error), error.message)
  }
  return final ?? live.cutOff(CLOSED) ?? failureResponse(NETWORK_ERROR, WEB_BACKEND_TEXT.streamCutOff)
}

export async function readStream(url, payload, onMessages, signal) {
  const state = { started: Date.now(), opened: null, final: null }
  const track = (messages) => messages.forEach((message) => {
    if (message.kind === MESSAGE_OPEN) state.opened = message.response
    if (message.kind === MESSAGE_RESPONSE) state.final = message.response
  })
  try {
    const answer = await reach(url, {
      method: 'POST',
      headers: { 'Content-Type': JSON_TYPE },
      body: JSON.stringify(payload),
      signal,
    })
    if (isTooLarge(answer)) throw statusError(answer.status)
    if ((answer.headers.get('content-type') || '').includes(JSON_TYPE)) return await answer.json()
    if (!answer.ok) throw statusError(answer.status)
    await readMessages(answer.body, onMessages, track)
  } catch (error) {
    const outcome = endOutcome(state, signal.aborted, error.message, failureKind(error))
    onMessages([outcome.ended])
    return outcome.response
  }
  if (state.final) return state.final
  const outcome = endOutcome(state, false, WEB_BACKEND_TEXT.streamCutOff)
  onMessages([outcome.ended])
  return outcome.response
}
