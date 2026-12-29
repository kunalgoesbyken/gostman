import { DESKTOP_BACKEND_TEXT as TEXT } from './desktopBackendText'
import { ENCODING_BASE64 } from '../base64'

const DATA_URL_SEPARATOR = ','

const decoder = new TextDecoder('utf-8', { ignoreBOM: true })

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(DATA_URL_SEPARATOR) + 1))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

async function readBody(answer, encoding) {
  if (encoding === ENCODING_BASE64) return blobToBase64(await answer.blob())
  return decoder.decode(await answer.arrayBuffer())
}

export async function withFetchedBody({ bodyPath, ...response }) {
  if (!bodyPath) return response
  const answer = await fetch(bodyPath, { cache: 'no-store' })
  if (!answer.ok) throw new Error(TEXT.bodyUnavailable(answer.status))
  return { ...response, body: await readBody(answer, response.bodyEncoding) }
}
