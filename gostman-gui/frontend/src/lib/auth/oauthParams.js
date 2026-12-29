import { parseRows, serializeRows } from '../request/rows'
import { isSensitiveName } from '../secrets/sensitiveNames'
import { OAUTH_TEXT } from './oauthText'
import { GRANT_AUTHORIZATION_CODE, GRANT_IMPLICIT } from './oauth'

export const PARAM_AUTHORIZE = 'authorize'
export const PARAM_TOKEN = 'token'
export const PARAM_TOKEN_HEADER = 'tokenHeader'
export const PARAM_REFRESH = 'refresh'

const AUDIENCE = 'audience'

export const paramPlacements = () => [
  { value: PARAM_AUTHORIZE, label: OAUTH_TEXT.params.authorize },
  { value: PARAM_TOKEN, label: OAUTH_TEXT.params.token },
  { value: PARAM_TOKEN_HEADER, label: OAUTH_TEXT.params.tokenHeader },
  { value: PARAM_REFRESH, label: OAUTH_TEXT.params.refresh },
]

export const defaultPlacement = (grant) => (grant === GRANT_AUTHORIZATION_CODE || grant === GRANT_IMPLICIT ? PARAM_AUTHORIZE : PARAM_TOKEN)

export const readParams = (config) => parseRows(config.params)

export const writeParams = (rows) => (rows.length > 0 ? serializeRows(rows) : '')

export const withAudience = (config) => writeParams([...readParams(config), { key: AUDIENCE, value: '', enabled: true, in: defaultPlacement(config.grant) }])

export const hasAudience = (config) => readParams(config).some((row) => row.key.trim() === AUDIENCE)

export const secretParamValues = (config) => readParams(config).filter((row) => row.value !== '' && isSensitiveName(row.key)).map((row) => row.value)
