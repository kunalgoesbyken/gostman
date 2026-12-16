import { resolveBodyType } from './body'
import { foldQueryParams } from './queryString'
import { normalizeTags } from './tags'
import { TAB_BAR_TEXT } from '../tabs/tabBarText'

export const GRAPHQL_METHOD = 'GRAPHQL'
export const AUTH_BASIC = 'basic'
export const AUTH_BEARER = 'bearer'
export const AUTH_API_KEY = 'apikey'
export const AUTH_OAUTH2 = 'oauth2'
export const AUTH_AWS = 'awsv4'
export const GRANT_CLIENT_CREDENTIALS = 'client_credentials'

const DEFAULT_OAUTH2 = {
  grant: GRANT_CLIENT_CREDENTIALS,
  authUrl: '',
  tokenUrl: '',
  clientId: '',
  clientSecret: '',
  scope: '',
  username: '',
  password: '',
  callbackUrl: '',
  credentialsIn: '',
  pkce: true,
  headerPrefix: '',
  accessToken: '',
  refreshToken: '',
  expiresAt: 0,
  resource: '',
  issuer: '',
  deviceUrl: '',
  sendIdToken: false,
  idToken: '',
  tokenEnvironment: '',
}

const DEFAULT_AUTH = { type: '', username: '', password: '', token: '', key: '', value: '', in: '', oauth2: DEFAULT_OAUTH2 }

const DEFAULT_OPTIONS = {
  timeoutMs: 0,
  noFollowRedirects: false,
  insecureTLS: false,
  stream: false,
  streamReconnect: false,
  streamMaxEvents: 0,
  streamMaxSeconds: 0,
  skipCookies: false,
  discardCookies: false,
  socketIoPath: '',
  socketIoAuth: '',
  httpVersion: '',
  rpcTransport: '',
}

const DEFAULT_FIELDS = {
  id: '',
  name: '',
  description: '',
  tags: [],
  method: 'GET',
  url: '',
  headers: '{}',
  body: '',
  bodyType: '',
  queryParams: '{}',
  folderId: '',
  graphqlQuery: '',
  graphqlVariables: '{}',
  auth: DEFAULT_AUTH,
  options: DEFAULT_OPTIONS,
  extractors: '',
  assertions: '',
  examples: '',
  preScript: '',
  postScript: '',
  grpcMethod: '',
  grpcMessage: '',
  grpcProtos: '',
  grpcImportRoots: '',
  mcpMethod: '',
  mcpTool: '',
  mcpArguments: '',
  socketProtocol: '',
  socketMessages: '',
  vars: '{}',
  notes: '',
  jsonDepth: '',
  defaultView: '',
  timestamp: '',
  sortOrder: 0,
  linkedTo: '',
}

const DEFAULT_ENTRIES = Object.entries(DEFAULT_FIELDS)

const defaultName = () => TAB_BAR_TEXT.newRequest

let namedDefaults = DEFAULT_FIELDS

function defaultRequest() {
  const name = defaultName()
  if (namedDefaults.name !== name) namedDefaults = { ...DEFAULT_FIELDS, name }
  return namedDefaults
}

export const normalizeAuth = (raw) => ({ ...DEFAULT_AUTH, ...raw, oauth2: { ...DEFAULT_OAUTH2, ...raw?.oauth2 } })

export function normalizeRequest(raw) {
  const source = raw || {}
  const request = {}
  for (const [field, fallback] of DEFAULT_ENTRIES) {
    request[field] = source[field] || fallback
  }
  request.name = source.name || defaultName()
  request.tags = normalizeTags(source.tags)
  request.auth = normalizeAuth(source.auth)
  request.options = { ...DEFAULT_OPTIONS, ...source.options }
  request.bodyType = resolveBodyType(request.bodyType, request.body)
  return { ...request, ...foldQueryParams(request.url, request.queryParams) }
}

const withoutDefaultValues = (values, defaults) => Object.fromEntries(
  Object.entries(values || {}).filter(([field, value]) => value !== defaults[field])
)

export function compactRequest(request) {
  const { auth, options, ...fields } = request
  const { oauth2, ...credentials } = auth || {}
  return {
    ...withoutDefaultValues(fields, defaultRequest()),
    auth: { ...withoutDefaultValues(credentials, DEFAULT_AUTH), oauth2: withoutDefaultValues(oauth2, DEFAULT_OAUTH2) },
    options: withoutDefaultValues(options, DEFAULT_OPTIONS),
  }
}

export const isUntouchedRequest = (request) => (
  JSON.stringify(compactRequest(normalizeRequest(request))) === JSON.stringify(compactRequest(normalizeRequest({ folderId: request.folderId })))
)

export function toEngineRequest(request, variables, cookies = []) {
  const { inherited = [] } = request
  const { method, url, headers, queryParams, body, bodyType, graphqlQuery, graphqlVariables, auth, options } = normalizeRequest(request)
  return { method, url, headers, queryParams, body, bodyType, graphqlQuery, graphqlVariables, auth, options, variables, cookies, inherited }
}
