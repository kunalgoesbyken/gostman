export const JSON_TYPE = 'application/json'
export const FORM_TYPE = 'application/x-www-form-urlencoded'
export const MULTIPART_TYPE = 'multipart/form-data'

const JSON_SUFFIX = '+json'
const XML_SUFFIX = '+xml'

export const mimeEssence = (mime) => (typeof mime === 'string' ? mime.split(';')[0].trim().toLowerCase() : '')

const subtypeOf = (essence) => essence.split('/')[1] ?? ''

export const isJsonMime = (essence) => subtypeOf(essence) === 'json' || essence.endsWith(JSON_SUFFIX)

export const isXmlMime = (essence) => subtypeOf(essence) === 'xml' || essence.endsWith(XML_SUFFIX)
