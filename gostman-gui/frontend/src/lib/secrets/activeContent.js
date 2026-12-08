import { attachedPaths, attachesFile, withoutAttachedFiles } from '../request/attachments'
import { isLocalCommand } from '../mcp/mcp'
import { RAW_SOCKET_METHODS } from '../request/body'
import { AUTH_AWS, AUTH_OAUTH2, normalizeRequest } from '../request/request'
import { someText, mapText, textsIn } from '../request/textValues'
import { fileReferencesIn, hasFileReference, withoutFileReferences } from '../variables/variables'
import { filePathOf } from '../variables/variableNames'
import { importRootsOf } from '../grpc/grpc'

export const SCRIPT_FIELDS = ['preScript', 'postScript']

export const NO_AUTH = { type: '' }
export const NO_SCRIPTS = Object.fromEntries(SCRIPT_FIELDS.map((field) => [field, '']))

const hasScript = (request) => SCRIPT_FIELDS.some((field) => request[field].trim() !== '')

export const readsFiles = (request) => someText(request, hasFileReference) || attachesFile(request.body) || importRootsOf(request).length > 0

export const withoutFileContent = (value) => mapText(value, withoutFileReferences)

const textReadsOf = (texts) => texts.flatMap(fileReferencesIn)

const otherReadsOf = (request) => [...attachedPaths(request.body), ...importRootsOf(request)]

export function addsFileReads(before, after) {
  const beforeTexts = new Set(textsIn(before))
  const addedTexts = textsIn(after).filter((text) => !beforeTexts.has(text))
  const knownTextReads = addedTexts.length > 0 ? textReadsOf([...beforeTexts]) : []
  const known = new Set([...knownTextReads, ...otherReadsOf(before)])
  return [...textReadsOf(addedTexts), ...otherReadsOf(after)].some((read) => !known.has(read))
}

const readPathsOf = (value) => [...textReadsOf(textsIn(value)).map(filePathOf), ...otherReadsOf(value)]

export const filePathsIn = (values) => [...new Set(values.filter(Boolean).flatMap(readPathsOf).filter(Boolean))]

const isRawSocket = (request) => RAW_SOCKET_METHODS.includes(request.method)

const usesAwsProfile = (request) => request.auth.type === AUTH_AWS && (request.auth.aws?.profile ?? '').trim() !== ''

const withoutAwsProfile = (auth) => (auth.type === AUTH_AWS ? { ...auth, aws: { ...auth.aws, profile: '' } } : auth)

const ACTIVE_CHECKS = {
  scripts: hasScript,
  oauth: (request) => request.auth.type === AUTH_OAUTH2,
  commands: isLocalCommand,
  sockets: isRawSocket,
  files: readsFiles,
  awsProfile: usesAwsProfile,
}

export const activeKinds = (request) => Object.keys(ACTIVE_CHECKS).filter((kind) => ACTIVE_CHECKS[kind](request))

export const hasActiveContent = (request) => activeKinds(request).length > 0

export function withoutActiveContent(request) {
  const stripped = withoutFileContent(request)
  return normalizeRequest({
    ...stripped,
    ...NO_SCRIPTS,
    grpcImportRoots: '',
    body: withoutAttachedFiles(stripped.body),
    auth: stripped.auth.type === AUTH_OAUTH2 ? NO_AUTH : withoutAwsProfile(stripped.auth),
    url: isLocalCommand(stripped) || isRawSocket(stripped) ? '' : stripped.url,
  })
}
