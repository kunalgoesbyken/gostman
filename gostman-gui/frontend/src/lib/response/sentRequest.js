import { redactText } from '../secrets/redact'
import { sentSecrets, shownUrl } from '../shownUrl'

const hidden = (text, secrets) => (typeof text === 'string' && text !== '' ? redactText(text, secrets) : text)

const maskedHeader = (secrets) => (header) => (header.masked ? header : { ...header, value: hidden(header.value, secrets) })

const maskedPart = (secrets) => (part) => ({ ...part, value: hidden(part.value, secrets) })

export function withSentRequest(response, { resolved, auth, environment }) {
  const sent = response.request
  if (!sent) return response
  const secrets = sentSecrets(resolved, auth)
  const request = {
    ...sent,
    url: shownUrl(sent.url, resolved, auth),
    headers: (sent.headers ?? []).map(maskedHeader(secrets)),
    environment,
  }
  if (sent.body) request.body = { ...sent.body, body: hidden(sent.body.body, secrets) }
  if (sent.parts) request.parts = sent.parts.map(maskedPart(secrets))
  return { ...response, request }
}
