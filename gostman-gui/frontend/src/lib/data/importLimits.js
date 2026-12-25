import IMPORT_LIMITS from '../../../../../importer/limits.json'
import { canAttachFromDisk } from '../request/attachments'
import { formatBytes } from '../byteSize'
import { MEGABYTE, utf8ByteLength } from '../byteUnits'
import { WEB_FUNCTION_BODY_BYTES } from '../webLimits'
import { IMPORT_TEXT } from './importText'

const WEB_FILES_BYTES = 10 * MEGABYTE
const LOCAL_FILES_BYTES = IMPORT_LIMITS.maxBytes

const isWebImport = () => !canAttachFromDisk()

export const importFilesLimit = () => (isWebImport() ? WEB_FILES_BYTES : LOCAL_FILES_BYTES)

const webLimitMessage = (bytes) => (isWebImport() && bytes > WEB_FUNCTION_BODY_BYTES ? IMPORT_TEXT.tooLargeForWeb(formatBytes(bytes)) : '')

export const webLimitMessageFor = (payload) => (isWebImport() ? webLimitMessage(utf8ByteLength(JSON.stringify(payload))) : '')
