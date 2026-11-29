import { canAttachFromDisk } from '../request/attachments'
import { formatBytes } from '../byteSize'
import { IMPORT_TEXT } from './importText'

const WEB_IMPORT_BYTES = 4.5 * 1024 * 1024

const isWebImport = () => !canAttachFromDisk()

export const webLimitMessage = (bytes) => (isWebImport() && bytes > WEB_IMPORT_BYTES ? IMPORT_TEXT.tooLargeForWeb(formatBytes(bytes)) : '')

export const webLimitMessageFor = (payload) => (isWebImport() ? webLimitMessage(new TextEncoder().encode(JSON.stringify(payload)).length) : '')
