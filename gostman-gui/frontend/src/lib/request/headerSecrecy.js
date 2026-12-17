import { isCredentialHeader, isSensitiveName } from '../secrets/sensitiveNames'
import { placeholderNames } from '../variables/placeholders'

export const NOT_SECRET = false

export const asksHeaderSecrecy = (name) => !isCredentialHeader(name) && (isSensitiveName(name) || placeholderNames(String(name)).length > 0)

export const isMarkedNotSecret = (row) => row.secret === NOT_SECRET
