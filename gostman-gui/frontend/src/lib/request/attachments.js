import { bytesToBase64 } from '../base64'
import { parseJSON, stringOr } from '../dataUtils'
import { MEGABYTE } from '../byteUnits'

const RELAYED_ATTACHMENT_BYTES = 3 * MEGABYTE
const LOCAL_ATTACHMENT_BYTES = 5 * MEGABYTE

export const EMPTY_ATTACHMENT = { fileName: '', contentType: '', data: '', empty: false }

const PATH_SEPARATORS = /[\\/]/

export const shownAttachment = ({ fileName, data, path, empty }) => {
  const shown = { fileName: stringOr(fileName), data: stringOr(data), path: stringOr(path) }
  return { ...shown, hasContent: shown.data !== '' || shown.path !== '' || empty === true }
}

let disk = null

export const allowDiskAttachments = (bindings) => {
  disk = bindings
}

export const canAttachFromDisk = () => disk !== null

export const measureAttachment = (path) => disk.measure(path)

export const maxAttachmentBytes = () => (canAttachFromDisk() ? LOCAL_ATTACHMENT_BYTES : RELAYED_ATTACHMENT_BYTES)

export async function pickAttachment(title) {
  const path = await disk.pick(title)
  if (!path) return null
  return { ...EMPTY_ATTACHMENT, fileName: path.split(PATH_SEPARATORS).pop(), path }
}

export async function readAttachment(file) {
  const bytes = new Uint8Array(await file.arrayBuffer())
  return { fileName: file.name, contentType: file.type, data: bytesToBase64(bytes), path: '', empty: bytes.length === 0 }
}

const isAttachedFile = (value) => Boolean(value) && typeof value === 'object' && typeof value.path === 'string' && value.path !== '' && 'fileName' in value

const holdsAttachedFile = (parsed) => (Array.isArray(parsed) ? parsed.some(isAttachedFile) : isAttachedFile(parsed))

export const attachesFile = (body) => holdsAttachedFile(parseJSON(body, null))

export function attachedPaths(body) {
  const parsed = parseJSON(body, null)
  return (Array.isArray(parsed) ? parsed : [parsed]).filter(isAttachedFile).map((file) => file.path)
}

const detached = (value) => (isAttachedFile(value) ? { ...value, path: '' } : value)

export function withoutAttachedFiles(body) {
  const parsed = parseJSON(body, null)
  if (!holdsAttachedFile(parsed)) return body
  return JSON.stringify(Array.isArray(parsed) ? parsed.map(detached) : detached(parsed))
}
