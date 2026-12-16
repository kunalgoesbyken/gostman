import { isSentRow, parseRows } from '../request/rows'

export const UNTITLED_REQUEST = 'Untitled request'

export const AUTH_IN_HEADER = 'header'
export const AUTH_IN_QUERY = 'query'

export const asText = (value) => (value === undefined || value === null ? '' : String(value))

export const sentRows = (json) => parseRows(json).filter(isSentRow)

export const hasKey = (entry) => asText(entry?.key).trim() !== ''

export const apiKeyLocation = (location) => (location === AUTH_IN_QUERY ? AUTH_IN_QUERY : AUTH_IN_HEADER)
