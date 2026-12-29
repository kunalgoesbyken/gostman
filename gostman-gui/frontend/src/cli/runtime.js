import { extractOutcome, extractVariables, parseExtractors } from '../lib/request/chaining'
import { buildCollectionTree, collectRequests, listFolders } from '../lib/tree/collectionTree'
import { normalizeRequest } from '../lib/request/request'
import { SCOPE_SESSION } from '../lib/scripting/scopes'

export { contractChecks, operationKey } from '../lib/specs/contract'
export { contractCoverage } from '../lib/run/coverage'
export { negativeFindings, negativeVariants } from '../lib/run/negative'
export { mergeCookies } from '../lib/auth/cookies'
export { buildDocs } from '../lib/docs'
export { toGrpcCall } from '../lib/grpc/grpc'
export { toMcpCall } from '../lib/mcp/mcp'
export { mcpOutputChecks } from '../lib/mcp/mcpOutput'
export { flowAdvance, flowBegin } from '../lib/flows/engine'
export { applyInputs } from '../lib/flows/inputs'
export { flowMetrics } from '../lib/flows/metrics'
export { compactFlow, normalizeFlow } from '../lib/flows/model'
export { exportToPostman } from '../lib/data/postmanExport'
export { normalizeRequest, toEngineRequest } from '../lib/request/request'
export { resolveLinks } from '../lib/request/links'
export { declaredVariables, generatedTexts, pendingGenerations, sentVariables, variableMessage } from '../lib/variables/requestVariables'
export { countActiveAssertions, snapshotRefreshes } from '../lib/scripting/assertions'
export { runJob } from '../lib/scripting/job'
export { settleExtraction } from '../lib/run/extractionHistory'
export { pendingDynamics } from '../lib/scripting/dynamics'
export { collectionHosts } from '../lib/scripting/destinations'
export { acceptedCookies, scriptCookies } from '../lib/scripting/scriptCookies'
export { MAX_FLOW_STEPS, MAX_SENDS, SEND_TIMEOUT_MS, TIMEOUT_MS, extractAllowance, scriptAllowance } from '../lib/scripting/limits'
export { applyRequestEdits, requestSubject, responseSubject, scriptedRequest } from '../lib/scripting/subjects'
export { isSocketAddress } from '../lib/realtime/socketUrl'

export const requestsInFolder = (folders, requests, folderId, sharedOrder) => (
  collectRequests(buildCollectionTree(folders, requests, sharedOrder), folderId)
)

export const folderPaths = (folders) => (
  listFolders(buildCollectionTree(folders, [])).map(({ folder, path }) => ({ id: folder.id, path }))
)

export const normalizeRequests = (requests) => requests.map((request) => normalizeRequest(request))

export const extract = (request, response) => extractVariables(parseExtractors(request.extractors), response)

export const extraction = (request, response) => extractOutcome(parseExtractors(request.extractors), response, SCOPE_SESSION)
