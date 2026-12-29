import LIMITS from '../../../../../engine/limits.json'

export const STATUS_MIN = LIMITS.lowestStatus
export const STATUS_MAX = LIMITS.highestStatus
export const STATUS_UNAUTHORIZED = 401

export const FAMILY_SUCCESS = 'success'
export const FAMILY_REDIRECT = 'redirect'
export const FAMILY_CLIENT_ERROR = 'clientError'
export const FAMILY_SERVER_ERROR = 'serverError'

const FAMILIES = { 2: FAMILY_SUCCESS, 3: FAMILY_REDIRECT, 4: FAMILY_CLIENT_ERROR, 5: FAMILY_SERVER_ERROR }
const HUNDRED = 100

export const isStatusCode = (status) => Number.isInteger(status) && status >= STATUS_MIN && status <= STATUS_MAX

export const statusFamily = (status) => FAMILIES[Math.floor(status / HUNDRED)] ?? null
