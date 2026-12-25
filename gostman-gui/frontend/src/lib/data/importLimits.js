import IMPORT_LIMITS from '../../../../../importer/limits.json'
import { canAttachFromDisk } from '../request/attachments'
import { formatBytes } from '../byteSize'
import { IMPORT_TEXT } from './importText'

const WEB_IMPORT_BYTES = 4.5 * 1024 * 1024
const WEB_FILES_BYTES = 10 * 1024 * 1024
const LOCAL_FILES_BYTES = IMPORT_LIMITS.maxBytes

const isWebImport = () => !canAttachFromDisk()

export const importFilesLimit = () => (isWebImport() ? WEB_FILES_BYTES : LOCAL_FILES_BYTES)

const webLimitMessage = (bytes) => (isWebImport() && bytes > WEB_IMPORT_BYTES ? IMPORT_TEXT.tooLargeForWeb(formatBytes(bytes)) : '')

export const webLimitMessageFor = (payload) => (isWebImport() ? webLimitMessage(new TextEncoder().encode(JSON.stringify(payload)).length) : '')
