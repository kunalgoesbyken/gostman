import { introspectionRequest, readSchema } from '../graphql/graphqlSchema'
import { serializeProtoFiles } from '../grpc/grpc'
import { withInheritance } from '../request/inheritance'
import { protocolUpdates } from '../request/requestProtocols'
import { askToRun, needsApproval } from '../secrets/localCommands'
import { isLocalCommand } from '../mcp/mcp'
import { retryStep, signInToMcp } from '../mcp/mcpAuth'
import { compareTools, rememberTools } from '../mcp/mcpChecks'
import { EXECUTION_TEXT } from '../run/executionText'
import { AUTH_OAUTH2 } from '../request/request'
import { errorMessageOf as messageOf, failureState } from '../response/responseError'
import { nextSendSequence } from './context'

export function createProtocolActions({ backend, store, activeTab, tabById, activeVariables, activeEnvironmentId, cancelTab }) {
  function chooseProtocol(id) {
    const tab = activeTab()
    cancelTab(tab)
    store().clearTabResponse(tab.id)
    store().updateTabRequest(tab.id, protocolUpdates(id, tab.request))
  }

  async function loadSchema() {
    const tab = activeTab()
    const sequence = nextSendSequence()
    store().patchTab(tab.id, { schema: { loading: true } })
    const response = await backend.send(`${tab.id}-schema-${sequence}`, introspectionRequest(withInheritance(store(), tab.request)), activeVariables())
    store().patchTab(tab.id, { schema: readSchema(response) })
  }

  async function loadGrpcSchema() {
    const tab = activeTab()
    store().patchTab(tab.id, { grpcSchema: { loading: true } })
    try {
      store().patchTab(tab.id, { grpcSchema: await backend.describeGrpc(withInheritance(store(), tab.request), activeVariables()) })
    } catch (error) {
      store().patchTab(tab.id, { grpcSchema: failureState(error) })
    }
  }

  async function mayRunCommand(request) {
    if (!needsApproval(backend, request, activeVariables())) return true
    return askToRun(store().showConfirm, request, activeVariables())
  }

  async function describeMcpServer(tabId) {
    const { request } = tabById(tabId)
    try {
      const catalog = await backend.describeMcp(withInheritance(store(), request), activeVariables())
      const changes = compareTools(catalog)
      if (!changes || changes.firstSeen) rememberTools(catalog)
      return { ...catalog, changes }
    } catch (error) {
      return failureState(error)
    }
  }

  async function loadMcpCatalog() {
    const tab = activeTab()
    if (store().isRestricted && isLocalCommand(tab.request)) {
      store().patchTab(tab.id, { mcpCatalog: { error: EXECUTION_TEXT.restricted } })
      return
    }
    if (!(await mayRunCommand(tab.request))) return
    store().patchTab(tab.id, { mcpCatalog: { loading: true } })
    store().patchTab(tab.id, { mcpCatalog: await describeMcpServer(tab.id) })
  }

  function acceptMcpTools() {
    const tab = activeTab()
    rememberTools(tab.mcpCatalog)
    store().patchTab(tab.id, { mcpCatalog: { ...tab.mcpCatalog, changes: null } })
  }

  async function signInToMcpServer() {
    const tabId = activeTab().id
    const showSteps = (steps, running = true) => {
      if (tabById(tabId)) store().patchTab(tabId, { mcpAuth: { steps, running } })
    }
    if (store().isRestricted) {
      showSteps([{ step: 'probe', outcome: 'failed', detail: EXECUTION_TEXT.restricted }], false)
      return
    }
    showSteps([])
    try {
      const request = withInheritance(store(), tabById(tabId).request)
      const tokenEnvironment = activeEnvironmentId()
      const oauth2 = await signInToMcp(backend, request, activeVariables(), showSteps)
      const steps = tabById(tabId)?.mcpAuth?.steps ?? []
      if (!oauth2 || !tabById(tabId)) {
        showSteps(steps, false)
        return
      }
      store().updateTabRequest(tabId, { auth: { ...tabById(tabId).request.auth, type: AUTH_OAUTH2, oauth2: { ...oauth2, tokenEnvironment } } })
      const catalog = await describeMcpServer(tabId)
      store().patchTab(tabId, { mcpCatalog: catalog })
      showSteps([...steps, retryStep(catalog)], false)
    } catch (error) {
      showSteps([...(tabById(tabId)?.mcpAuth?.steps ?? []), { step: 'probe', outcome: 'failed', detail: messageOf(error) }], false)
    }
  }

  const closeMcpSignIn = () => store().patchTab(activeTab().id, { mcpAuth: null })

  async function setGrpcProtos(files) {
    const tab = activeTab()
    store().updateTabRequest(tab.id, { grpcProtos: serializeProtoFiles(files) })
    if (files.length > 0) {
      await loadGrpcSchema()
      return
    }
    store().patchTab(tab.id, { grpcSchema: null })
  }

  return { chooseProtocol, loadSchema, loadGrpcSchema, mayRunCommand, loadMcpCatalog, acceptMcpTools, signInToMcpServer, closeMcpSignIn, setGrpcProtos }
}
