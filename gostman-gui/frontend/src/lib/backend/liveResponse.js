import { localizedText } from '../data/localized'
import { MESSAGE_CHUNK, MESSAGE_OPEN } from '../realtime/sse'
import { ENCODING_UTF8 } from '../base64'

const INCOMPLETE_NAMESPACE = 'engineMessages.incomplete.'
const NETWORK_KIND = 'network'
const CANCELLED_KIND = 'cancelled'

const encoder = new TextEncoder()

export function createLiveResponse(onProgress) {
  let head = null
  let body = ''
  let size = 0

  const snapshot = () => ({ ...head, body, bodyEncoding: ENCODING_UTF8, size })

  const apply = (messages) => {
    let changed = false
    for (const message of messages) {
      if (message.kind === MESSAGE_OPEN) {
        head = message.response
        changed = true
      } else if (message.kind === MESSAGE_CHUNK && head) {
        body += message.text
        size += encoder.encode(message.text).length
        changed = true
      }
    }
    if (changed && onProgress) onProgress(snapshot())
  }

  const cutOff = (code) => {
    if (!head) return null
    const localized = { code: INCOMPLETE_NAMESPACE + code, params: { status: head.statusCode, received: size, count: size, expected: 0, seconds: '' } }
    const incomplete = { reason: code === CANCELLED_KIND ? CANCELLED_KIND : NETWORK_KIND, received: size, text: localizedText(localized, ''), localized }
    return { ...snapshot(), failed: true, incomplete }
  }

  return { apply, cutOff }
}
