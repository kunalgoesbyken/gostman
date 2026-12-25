import { BODY_TYPES, RAW_SOCKET_BODY_TYPES } from '../request/body'
import { folderDepth, MAX_FOLDER_DEPTH, ROOT_ID } from '../tree/collectionTree'
import { SCRIPT_FIELDS, activeKinds, filePathsIn, hasActiveContent, withoutActiveContent } from '../secrets/activeContent'
import { asArray, isPlainObject, parseJSON, stringOr } from '../dataUtils'
import { sanitizeExamples } from '../request/examples'
import { cleanTimeoutMs } from '../request/timeout'
import { SCHEMES } from '../auth/authSchemes'
import { AUTH_INHERIT, AUTH_NONE, activeSettingsKinds, hasActiveSettings, normalizeScopeSettings, withoutActiveSettings } from '../request/inheritance'
import { clearToken } from '../auth/oauth'
import { AUTH_API_KEY, AUTH_BASIC, AUTH_BEARER, AUTH_OAUTH2, normalizeRequest } from '../request/request'
import { isLink } from '../request/links'
import { cleanOrder } from '../tree/sortOrder'
import { rootNumbering, sharedNumbering } from '../tree/treeMoves'
import { cleanColorChoice } from '../appearance/swatches'
import { normalizeTags } from '../request/tags'
import { remark, remarksOf } from './importRemarks'
import { FLOW_IMPORT_TEXT } from '../flows/flowsText'
import { IMPORT_EXPORT_TEXT } from './importExportText'
import { STEP_FLOW, STEP_REQUEST, compactFlow, mapSteps, normalizeFlow } from '../flows/model'
import IMPORT_LIMITS from '../../../../../importer/limits.json'
import { resolveFlow } from '../flows/validate'
import { mapInSlices } from './importSlices'
import { detailsOf } from '../variables/variableDetails'
import { UNTITLED_REQUEST, apiKeyLocation } from './exportFields'
import { isConditionsSet, normalizeNetworkConditions } from '../conditions/conditions'
import { HTTP_VERSION_CHOICES, RPC_TRANSPORT_CHOICES, isChoice } from '../request/requestTransports'

export { exportToPostman } from './postmanExport'
export { exportToMarkdown } from './markdownExport'

const MAX_NAMES_IN_WARNING = 5
const { maxNameChars: MAX_NAME_LENGTH, maxMethodLength: MAX_METHOD_LENGTH } = IMPORT_LIMITS

const GOSTMAN_FORMAT_VERSION = '2.0.0'
const DEFAULT_METHOD = 'GET'
const METHOD_TOKEN = /^[A-Z]+$/

const NO_AUTH = { type: '' }

const generateId = () => crypto.randomUUID()

const activeSettingsCount = (data) => [...data.folders, data.settings].filter(hasActiveSettings).length

export const countActiveRequests = (data) => data.requests.filter(hasActiveContent).length + activeSettingsCount(data)

export async function countActiveRequestsInSlices(data, onSlice) {
  const flags = await mapInSlices(data.requests, hasActiveContent, onSlice)
  return flags.filter(Boolean).length + activeSettingsCount(data)
}

export const activeKindsOf = (data) => [...new Set([
  ...data.requests.flatMap(activeKinds),
  ...[...data.folders, data.settings].flatMap(activeSettingsKinds),
])]

export const fileReadPathsOf = (data) => filePathsIn([...data.requests, ...[...data.folders, data.settings].map(normalizeScopeSettings)])

export const withoutActiveRequests = (data) => ({
  ...data,
  requests: data.requests.map(withoutActiveContent),
  folders: data.folders.map(withoutActiveSettings),
  settings: withoutActiveSettings(data.settings),
})

const tlsWarning = (requestNames) => (
  IMPORT_EXPORT_TEXT.tlsKept(requestNames.slice(0, MAX_NAMES_IN_WARNING).map((name) => `"${name}"`), requestNames.length - MAX_NAMES_IN_WARNING)
)

const withoutToken = (request) => ({ ...request, auth: { ...request.auth, oauth2: clearToken(request.auth.oauth2) } })

const withoutScopeToken = (scope) => (scope?.auth?.oauth2 ? { ...scope, auth: { ...scope.auth, oauth2: clearToken(scope.auth.oauth2) } } : scope)

const objectOf = (value) => {
  const parsed = typeof value === 'string' ? parseJSON(value, null) : value
  return isPlainObject(parsed) ? parsed : {}
}

const markedOnly = (meta) => {
  const marks = secretMarks(meta)
  return Object.keys(marks).length > 0 ? JSON.stringify(marks) : undefined
}

export function exportToGostman(requests, folders, environments, settings, collectionVariables = {}, sharedOrder = false, globals = [], flows = []) {
  return {
    version: GOSTMAN_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    gostman: {
      requests: requests.map(withoutToken),
      folders: folders.map(withoutScopeToken),
      environments,
      ...(globals.length > 0 && { globals }),
      variables: objectOf(collectionVariables.variables),
      variablesMeta: markedOnly(collectionVariables.meta),
      settings: withoutScopeToken(settings),
      ...(sharedOrder && { sharedOrder: true }),
      ...(flows.length > 0 && { flows: flows.map(compactFlow) }),
    },
  }
}

const invalidGostmanBackup = (error) => ({ success: false, error })

function importGostman(data) {
  const backup = data?.gostman
  if (!isPlainObject(backup)) return invalidGostmanBackup(IMPORT_EXPORT_TEXT.missingGostman)
  if (!Array.isArray(backup.requests)) return invalidGostmanBackup(IMPORT_EXPORT_TEXT.requestsNotArray)
  if (!Array.isArray(backup.folders)) return invalidGostmanBackup(IMPORT_EXPORT_TEXT.foldersNotArray)
  return {
    success: true,
    warnings: [],
    requests: backup.requests,
    folders: backup.folders,
    environments: asArray(backup.environments),
    globals: asArray(backup.globals),
    variables: objectOf(backup.variables),
    variablesMeta: stringOr(backup.variablesMeta),
    settings: backup.settings,
    sharedOrder: backup.sharedOrder === true,
    flows: asArray(backup.flows),
  }
}

async function parseYAML(yamlString) {
  const { loadYaml } = await import('./yamlLoad')
  try {
    return loadYaml(yamlString)
  } catch (error) {
    throw new Error(IMPORT_EXPORT_TEXT.invalidYaml(error.message))
  }
}

function parseStructuredText(text) {
  try {
    return JSON.parse(text)
  } catch {
    return parseYAML(text)
  }
}

async function detectImportFormat(text) {
  let data
  try {
    data = await parseStructuredText(text)
  } catch {
    return 'unknown'
  }
  if (!isPlainObject(data)) return 'unknown'
  if (data.gostman) return 'gostman'
  return 'unknown'
}

const IMPORT_READERS = new Map([
  ['gostman', { get label() { return IMPORT_EXPORT_TEXT.gostmanExport }, read: (text) => importGostman(JSON.parse(text)) }],
])

const importFailure = (error) => ({ success: false, error })

export async function parseImport(text) {
  const reader = IMPORT_READERS.get(await detectImportFormat(text))
  if (!reader) return importFailure(IMPORT_EXPORT_TEXT.undetected)
  try {
    const result = await reader.read(text)
    if (!result.success) return result
    if (result.requests.length === 0 && result.folders.length === 0) {
      return importFailure(IMPORT_EXPORT_TEXT.noRequests)
    }
    return { ...result, label: reader.label }
  } catch (error) {
    return importFailure(error?.message || IMPORT_EXPORT_TEXT.unreadable)
  }
}

const AUTH_TYPES = [AUTH_INHERIT, AUTH_BASIC, AUTH_BEARER, AUTH_API_KEY, AUTH_OAUTH2, ...Object.keys(SCHEMES)]
const OAUTH_TEXT_FIELDS = ['grant', 'authUrl', 'tokenUrl', 'clientId', 'clientSecret', 'scope', 'username', 'password', 'callbackUrl', 'credentialsIn', 'headerPrefix', 'resource', 'params', 'issuer', 'deviceUrl']
const AUTH_TEXT_FIELDS = ['username', 'password', 'token', 'key', 'value', 'domain']
const SCHEME_SECTIONS = Object.values(SCHEMES).filter((scheme) => scheme.section)
const REQUEST_TEXT_FIELDS = ['id', 'description', 'url', 'headers', 'body', 'queryParams', 'folderId', 'graphqlQuery', 'graphqlVariables', 'extractors', 'assertions', ...SCRIPT_FIELDS, 'grpcMethod', 'grpcMessage', 'grpcProtos', 'grpcImportRoots', 'mcpMethod', 'mcpTool', 'mcpArguments', 'socketProtocol', 'socketMessages', 'vars', 'notes', 'jsonDepth', 'defaultView']
const LINK_TEXT_FIELDS = ['id', 'folderId', 'linkedTo']
const SCOPE_TEXT_FIELDS = ['description', 'headers', 'assertions', 'notes', 'grpcImportRoots', 'grpcUploadedProtos', 'grpcUploadedAt', ...SCRIPT_FIELDS]
const BODY_TYPE_VALUES = [...BODY_TYPES, ...RAW_SOCKET_BODY_TYPES].map((type) => type.value)

const cleanName = (value, fallback) => stringOr(value).trim().slice(0, MAX_NAME_LENGTH) || fallback

const pickStrings = (source, fields) => Object.fromEntries(fields.map((field) => [field, stringOr(source[field])]))

function cleanMethod(value) {
  const method = stringOr(value).trim().toUpperCase()
  return method.length <= MAX_METHOD_LENGTH && METHOD_TOKEN.test(method) ? method : DEFAULT_METHOD
}

function sanitizeOAuth(raw) {
  if (!isPlainObject(raw)) return {}
  return { ...pickStrings(raw, OAUTH_TEXT_FIELDS), pkce: raw.pkce !== false, sendIdToken: raw.sendIdToken === true }
}

function sanitizeSections(raw) {
  return Object.fromEntries(SCHEME_SECTIONS.map(({ section, fields }) => [
    section,
    isPlainObject(raw[section]) ? pickStrings(raw[section], fields.map((field) => field.key)) : {},
  ]))
}

const SCOPE_AUTH_TYPES = [AUTH_NONE, ...AUTH_TYPES]

function sanitizeAuth(raw, types = AUTH_TYPES) {
  if (!isPlainObject(raw) || !types.includes(raw.type)) return NO_AUTH
  return { ...pickStrings(raw, AUTH_TEXT_FIELDS), type: raw.type, in: apiKeyLocation(raw.in), oauth2: sanitizeOAuth(raw.oauth2), ...sanitizeSections(raw) }
}

const OPTION_COUNTS = ['streamMaxEvents', 'streamMaxSeconds']
const OPTION_FLAGS = ['noFollowRedirects', 'stream', 'streamReconnect', 'skipCookies', 'discardCookies']
const OPTION_TEXTS = ['socketIoPath', 'socketIoAuth']

function positiveCount(value) {
  const count = Math.trunc(Number(value))
  return Number.isFinite(count) && count > 0 ? count : 0
}

function sanitizeOptions(raw) {
  const options = isPlainObject(raw) ? raw : {}
  return {
    timeoutMs: cleanTimeoutMs(options.timeoutMs),
    ...Object.fromEntries(OPTION_COUNTS.map((key) => [key, positiveCount(options[key])])),
    ...Object.fromEntries(OPTION_FLAGS.map((key) => [key, options[key] === true])),
    ...pickStrings(options, OPTION_TEXTS),
    ...(isConditionsSet(options.conditions) && { conditions: normalizeNetworkConditions(options.conditions) }),
    httpVersion: isChoice(HTTP_VERSION_CHOICES, options.httpVersion) ? options.httpVersion : '',
    rpcTransport: isChoice(RPC_TRANSPORT_CHOICES, options.rpcTransport) ? options.rpcTransport : '',
    insecureTLS: false,
  }
}

function sanitizeLink(raw) {
  return normalizeRequest({
    ...pickStrings(raw, LINK_TEXT_FIELDS),
    name: cleanName(raw.name, UNTITLED_REQUEST),
    sortOrder: cleanOrder(raw.sortOrder),
  })
}

function sanitizeRequest(raw) {
  if (stringOr(raw.linkedTo) !== '') return sanitizeLink(raw)
  return normalizeRequest({
    ...pickStrings(raw, REQUEST_TEXT_FIELDS),
    name: cleanName(raw.name, UNTITLED_REQUEST),
    tags: normalizeTags(raw.tags),
    sortOrder: cleanOrder(raw.sortOrder),
    method: cleanMethod(raw.method),
    bodyType: BODY_TYPE_VALUES.includes(raw.bodyType) ? raw.bodyType : '',
    examples: sanitizeExamples(stringOr(raw.examples)),
    auth: sanitizeAuth(raw.auth),
    options: sanitizeOptions(raw.options),
  })
}

const sanitizeScope = (raw) => normalizeScopeSettings({
  ...pickStrings(isPlainObject(raw) ? raw : {}, SCOPE_TEXT_FIELDS),
  auth: sanitizeAuth(raw?.auth, SCOPE_AUTH_TYPES),
  scriptTimeoutMs: raw?.scriptTimeoutMs,
  conditions: raw?.conditions,
})

const sanitizeFolder = (raw) => ({
  id: stringOr(raw.id),
  name: cleanName(raw.name, IMPORT_EXPORT_TEXT.untitledFolder),
  isOpen: raw.isOpen === true,
  parentId: stringOr(raw.parentId),
  sortOrder: cleanOrder(raw.sortOrder),
  variables: stringOr(raw.variables) || '{}',
  color: cleanColorChoice(raw.color),
  tags: normalizeTags(raw.tags),
  ...sanitizeScope(raw),
  ...(typeof raw.collectionVariables === 'string' && { collectionVariables: raw.collectionVariables }),
  ...(typeof raw.collectionVariablesMeta === 'string' && { collectionVariablesMeta: JSON.stringify(secretMarks(raw.collectionVariablesMeta)) }),
})

const variableMark = (mark) => ({ ...(mark?.secret === true && { secret: true }), ...(mark?.enabled === false && { enabled: false }), ...detailsOf(mark) })

const secretMarks = (meta) => Object.fromEntries(
  Object.entries(parseJSON(stringOr(meta), {}) || {})
    .map(([name, mark]) => [name, variableMark(mark)])
    .filter(([, mark]) => Object.keys(mark).length > 0),
)

const sanitizeEnvironment = (raw) => ({
  id: stringOr(raw.id),
  name: cleanName(raw.name, IMPORT_EXPORT_TEXT.untitledEnvironment),
  variables: stringOr(raw.variables),
  color: stringOr(raw.color),
  extends: stringOr(raw.extends),
  meta: JSON.stringify(secretMarks(raw.meta)),
  folderId: stringOr(raw.folderId),
  protected: raw.protected === true,
})

function assignFreshIds(items, takenIds) {
  const usedIds = new Set(takenIds)
  const renamed = new Map()
  const assigned = items.map((item) => {
    const keepsId = item.id !== '' && !usedIds.has(item.id)
    const id = keepsId ? item.id : generateId()
    usedIds.add(id)
    if (item.id !== '' && !renamed.has(item.id)) renamed.set(item.id, id)
    return { ...item, id }
  })
  return { assigned, renamed }
}

const LINKS = {
  [STEP_REQUEST]: { id: 'requestId', name: 'request', missing: 'requests', reaches: (step) => step.requestId !== '' || step.request !== '' },
  [STEP_FLOW]: { id: 'flowId', name: 'flow', missing: 'flows', reaches: (step, known) => resolveFlow(step, known) !== null },
}

function linkedFlow(flow, id, renamedBy, known) {
  const missing = { requests: [], flows: [] }
  const steps = mapSteps(flow.steps, (step) => {
    const link = LINKS[step.kind]
    if (!link || (!step[link.id] && !step[link.name])) return step
    const linked = { ...step, [link.id]: renamedBy[link.missing].get(step[link.id]) || '' }
    if (!link.reaches(linked, known)) missing[link.missing].push(step[link.name])
    return linked
  })
  return { flow: { ...flow, id, steps }, missing }
}

const uniqueNames = (names) => [...new Set(names.filter(Boolean))]

function missingFlowsRemark(flow, references) {
  const names = uniqueNames(references)
  return names.length > 0 ? FLOW_IMPORT_TEXT.missingFlowsNamed(flow.name, names) : FLOW_IMPORT_TEXT.missingFlows(flow.name)
}

const flowRemarks = ({ flow, missing }) => [
  ...(missing.requests.length > 0 ? [remark(FLOW_IMPORT_TEXT.missingRequests(flow.name), true)] : []),
  ...(missing.flows.length > 0 ? [remark(missingFlowsRemark(flow, missing.flows), true)] : []),
]

function sanitizeFlows(rawFlows, renamed, existingFlows) {
  const flows = asArray(rawFlows).filter(isPlainObject).map(normalizeFlow)
  const ids = flows.map(() => generateId())
  const renamedFlows = new Map()
  flows.forEach((flow, position) => {
    if (flow.id !== '' && !renamedFlows.has(flow.id)) renamedFlows.set(flow.id, ids[position])
  })
  const known = [...flows.map((flow, position) => ({ ...flow, id: ids[position] })), ...existingFlows]
  const linked = flows.map((flow, position) => linkedFlow(flow, ids[position], { requests: renamed, flows: renamedFlows }, known))
  return {
    flows: linked.map(({ flow }) => flow),
    remarks: linked.flatMap(flowRemarks),
  }
}

function flattenDeepFolders(folders) {
  const parentOf = new Map(folders.map((folder) => [folder.id, folder.parentId]))
  const isTooDeep = (folder) => folderDepth(folder.id, parentOf) > MAX_FOLDER_DEPTH
  return folders.map((folder) => (isTooDeep(folder) ? { ...folder, parentId: ROOT_ID } : folder))
}

const rawRequestsOf = (data) => asArray(data?.requests).filter(isPlainObject)

function sanitizedImport(data, existing, rawRequests, sanitizedRequests) {
  const requestsWithoutTls = rawRequests
    .filter((request) => request.options?.insecureTLS)
    .map((request) => cleanName(request.name, UNTITLED_REQUEST))

  const folderIds = assignFreshIds(asArray(data?.folders).filter(isPlainObject).map(sanitizeFolder), existing.folderIds)
  const inImport = (id) => folderIds.renamed.get(id) || ROOT_ID
  const linkedFolders = folderIds.assigned.map((folder) => ({ ...folder, parentId: inImport(folder.parentId) }))
  const flattenedFolders = flattenDeepFolders(linkedFolders)
  const flattenedCount = flattenedFolders.filter((folder, index) => folder.parentId !== linkedFolders[index].parentId).length

  const requestIds = assignFreshIds(sanitizedRequests, existing.requestIds)
  const placedRequests = requestIds.assigned.map((request) => ({ ...request, folderId: inImport(request.folderId), timestamp: '' }))
  const sourceOf = (request) => requestIds.renamed.get(request.linkedTo)
  const isOrphan = (request) => isLink(request) && (!sourceOf(request) || sourceOf(request) === request.id)
  const orphanLinks = placedRequests.filter(isOrphan)
  const linkedRequests = placedRequests.filter((request) => !isOrphan(request)).map((request) => (isLink(request) ? { ...request, linkedTo: sourceOf(request) } : request))
  const linked = { folders: flattenedFolders, requests: linkedRequests }
  const { folders, requests } = rootNumbering(data?.sharedOrder === true ? linked : sharedNumbering(linked))
  const flows = sanitizeFlows(data?.flows, requestIds.renamed, existing.flows)

  return {
    requests,
    folders,
    environments: asArray(data?.environments).filter(isPlainObject).map(sanitizeEnvironment).map((environment) => ({ ...environment, folderId: inImport(environment.folderId) })),
    globals: asArray(data?.globals).filter(isPlainObject).map(sanitizeEnvironment).map((environment) => ({ ...environment, protected: false })),
    variables: objectOf(data?.variables),
    variablesMeta: JSON.stringify(secretMarks(data?.variablesMeta)),
    settings: sanitizeScope(data?.settings),
    flows: flows.flows,
    remarks: [
      ...remarksOf(data),
      ...flows.remarks,
      ...orphanLinks.map((link) => remark(IMPORT_EXPORT_TEXT.linkWithoutSource(link.name), true)),
      ...(requestsWithoutTls.length > 0 ? [remark(tlsWarning(requestsWithoutTls), true)] : []),
      ...(flattenedCount > 0 ? [remark(IMPORT_EXPORT_TEXT.flattened(flattenedCount, MAX_FOLDER_DEPTH), true)] : []),
    ],
  }
}

export function sanitizeImport(data, existing) {
  const rawRequests = rawRequestsOf(data)
  return sanitizedImport(data, existing, rawRequests, rawRequests.map(sanitizeRequest))
}

export async function sanitizeImportInSlices(data, existing, onSlice) {
  const rawRequests = rawRequestsOf(data)
  return sanitizedImport(data, existing, rawRequests, await mapInSlices(rawRequests, sanitizeRequest, onSlice))
}
