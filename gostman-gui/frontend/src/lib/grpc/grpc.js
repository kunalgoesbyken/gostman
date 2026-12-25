import { omit, parseJSON } from '../dataUtils'
import { fitsUploadBudget, readUploadedFolder, scopedProtos } from './grpcUploads'
import { GRPC_TEXT } from './grpcText'

export const GRPC_METHOD = 'GRPC'

export const isGrpcRequest = (request) => request.method === GRPC_METHOD
export const GRPC_PANEL = 'grpc'

const BLANK_MESSAGES = ['', '{}']

const isProtoFile = (file) => typeof file?.name === 'string' && typeof file?.content === 'string'

export function parseProtoFiles(json) {
  const files = parseJSON(json, [])
  return Array.isArray(files) ? files.filter(isProtoFile) : []
}

export const serializeProtoFiles = (files) => (files.length > 0 ? JSON.stringify(files) : '')

export async function readProtoFile(file) {
  return { name: file.name, content: await file.text() }
}

export function mergeProtoFiles(existing, added) {
  const earlier = new Map(existing.map((file) => [file.name, file.content]))
  const readded = new Set(added.map((file) => file.name))
  const changed = (file) => earlier.has(file.name) && earlier.get(file.name) !== file.content
  return [...existing.filter((file) => !readded.has(file.name)), ...added.map((file) => (changed(file) ? { ...file, replaced: true } : file))]
}

export async function addUploadedFolder(existing, fileList) {
  const result = await readUploadedFolder(fileList)
  if (result.kind !== 'success') return result
  const files = mergeProtoFiles(existing, result.files)
  return fitsUploadBudget(files) ? { kind: 'success', files } : { kind: 'limit' }
}

export const replacedProtoNames = (files) => files.filter((file) => file.replaced).map((file) => file.name)

export const importRootsOf = (value) => String(value?.grpcImportRoots || '').split(/[,\n]/).map((root) => root.trim()).filter(Boolean)

export function toGrpcTarget(request, variables) {
  const { url, headers, auth, options, grpcProtos, inherited = [] } = request
  const importRoots = [...importRootsOf(request), ...[...inherited].reverse().flatMap(importRootsOf)]
  const protos = parseProtoFiles(grpcProtos)
  const layers = inherited.map((layer) => omit(layer, 'grpcUploadedProtos'))
  return { address: url, headers, auth, options, variables, protos, importRoots, importSources: scopedProtos(inherited, protos), inherited: layers }
}

export function toGrpcCall(request, variables) {
  return { target: toGrpcTarget(request, variables), method: request.grpcMethod, message: request.grpcMessage }
}

export function findMethod(services, fullName) {
  return services.flatMap((service) => service.methods).find((method) => method.fullName === fullName)
}

export function methodKind(method) {
  if (method.clientStreaming && method.serverStreaming) return GRPC_TEXT.kinds.bidirectional
  if (method.clientStreaming) return GRPC_TEXT.kinds.client
  if (method.serverStreaming) return GRPC_TEXT.kinds.server
  return GRPC_TEXT.kinds.unary
}

export const isBlankMessage = (message) => BLANK_MESSAGES.includes(message.trim())
