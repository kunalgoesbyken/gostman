import { UNAVAILABLE_ERROR } from '../response/responseError'
import { RESTRICTED_ERROR } from '../response/response'
import { applyExtractors } from '../run/execution'
import { confirmProtected } from '../run/protectedGuard'
import { isFlowTab, isSpecTab } from '../../store/selectors'
import { isGrpcRequest } from '../grpc/grpc'
import { isMcpRequest } from '../mcp/mcp'
import { withInheritance } from '../request/inheritance'
import { isSocketAddress } from '../realtime/socketSessions'
import { VIEW_VARIABLES, viewOf } from '../request/requestView'
import { filledForm, withoutFormGiven } from '../variables/variablesForm'
import { withoutBodyComments } from '../json/jsonc'
import { historyCallOf, historyLimits } from '../response/keptResponses'
import { WORKSPACE_ACTIONS_TEXT as TEXT } from '../workspaceActionsText'
import { nextSendSequence } from './context'

const UNRECORDED_ERRORS = ['config', 'script', 'cancelled', RESTRICTED_ERROR, UNAVAILABLE_ERROR]

const lastSent = new WeakMap()

export function createSendActions(ctx) {
  const { backend, store, activeTab, tabById, activeVariables, attempt, cancelTab } = ctx

  async function runExtractors(tabId) {
    const tab = tabById(tabId)
    const extraction = tab && await applyExtractors(store, tab.request, tab.response)
    if (extraction) store().patchTab(tabId, { extraction })
  }

  async function send() {
    const tab = activeTab()
    if (isFlowTab(tab)) {
      ctx.flows.run(tab.id)
      return
    }
    if (isSpecTab(tab)) return
    if (isSocketAddress(tab.request.url, activeVariables())) {
      ctx.sockets.openFromAddressBar(tab.id)
      return
    }
    if (tab.pendingId) return
    const filled = viewOf(tab) === VIEW_VARIABLES ? filledForm(store(), tab.request, tab.formValues) : null
    if (filled && filled.problems.length > 0) {
      store().markFormAttempt(tab.id)
      return
    }
    const request = filled ? filled.request : tab.request
    if (!store().isRestricted && !(await ctx.protocols.mayRunCommand(request))) return
    if (!(await confirmProtected([request]))) return
    const pendingId = `${tab.id}-${nextSendSequence()}`
    store().startTabRequest(tab.id, pendingId)
    store().patchTab(tab.id, { pastRequest: null })
    const { auth, response, tests, extraction, sent: outgoing } = await ctx.execute(request, pendingId)
    if (outgoing) lastSent.set(response, outgoing)
    const sent = withoutBodyComments(withoutFormGiven(request))
    store().finishTabRequest(tab.id, pendingId, response, { tests, extraction }, sent)
    if (auth.oauth2 !== tab.request.auth.oauth2) ctx.oauth.setToken(tab.id, auth.oauth2)
    if (!UNRECORDED_ERRORS.includes(response.error)) {
      const at = new Date().toISOString()
      const responseId = await ctx.keptResponses.keep(response, sent)
      if (responseId) store().markKeptResponse(tab.id, response, responseId)
      store().addToHistory(sent, historyCallOf(response, at, { responseId }), historyLimits())
    }
  }

  const generateCode = attempt(TEXT.codeFailed, async () => {
    if (isGrpcRequest(activeTab().request)) throw new Error(TEXT.noGrpcCode)
    if (isMcpRequest(activeTab().request)) throw new Error(TEXT.noMcpCode)
    const prepared = await backend.prepare(withInheritance(store(), activeTab().request), activeVariables())
    const { generateAllSnippets } = await import('../codegen/codeGenerator')
    const sent = lastSent.get(activeTab().response)
    const preparedSent = sent && await backend.prepare(withInheritance(store(), sent.request), sent.variables).catch(() => null)
    const differs = preparedSent && JSON.stringify(preparedSent) !== JSON.stringify(prepared)
    store().openCodeDialog(generateAllSnippets(prepared), differs ? generateAllSnippets(preparedSent) : null)
  })

  return { runExtractors, send, generateCode, cancel: () => cancelTab(activeTab()) }
}
