import { CANCELLED_ERROR, SIGN_IN_ERROR, UNAVAILABLE_ERROR, messageOf } from '../response/responseError'
import { RESTRICTED_ERROR, failureResponse } from '../response/response'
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
import { RESPONSE_TEXT } from '../response/responseText'
import { WORKSPACE_ACTIONS_TEXT as TEXT } from '../workspaceActionsText'
import { nextSendSequence } from './context'

const CONFIG_ERROR = 'config'
const UNRECORDED_ERRORS = [CONFIG_ERROR, SIGN_IN_ERROR, 'script', CANCELLED_ERROR, RESTRICTED_ERROR, UNAVAILABLE_ERROR]

const RECEIVE_INTERVAL_MS = 120

const lastSent = new WeakMap()

function throttledReceiver(store, tabId, pendingId) {
  let shownAt = 0
  let timer = 0
  let latest = null
  const show = () => {
    timer = 0
    shownAt = Date.now()
    store().receiveTabResponse(tabId, pendingId, latest)
  }
  return (response) => {
    latest = response
    const wait = shownAt + RECEIVE_INTERVAL_MS - Date.now()
    if (wait <= 0) show()
    else if (!timer) timer = setTimeout(show, wait)
  }
}

export function createSendActions(ctx) {
  const { backend, store, activeTab, tabById, activeVariables, attempt, cancelTab } = ctx
  const sending = new Set()

  async function runExtractors(tabId) {
    const tab = tabById(tabId)
    const extraction = tab && await applyExtractors(store, tab.request, tab.response)
    if (extraction) store().patchTab(tabId, { extraction })
  }

  async function executeTab(tab, request, unverifiedServer) {
    const pendingId = `${tab.id}-${nextSendSequence()}`
    store().startTabRequest(tab.id, pendingId)
    sending.delete(tab.id)
    let outcome
    try {
      store().patchTab(tab.id, { pastRequest: null })
      outcome = await ctx.execute(unverifiedServer ? { ...request, unverifiedServer } : request, pendingId, undefined, throttledReceiver(store, tab.id, pendingId))
    } catch (error) {
      store().finishTabRequest(tab.id, pendingId, failureResponse(CONFIG_ERROR, messageOf(error)))
      return
    }
    const { auth, response, tests, extraction, sent: outgoing } = outcome
    if (outgoing) lastSent.set(response, outgoing)
    if (outgoing?.isUnverified) store().showNotice(RESPONSE_TEXT.withoutVerificationNotice)
    const isWaiting = tabById(tab.id)?.pendingId === pendingId
    const sent = withoutBodyComments(withoutFormGiven(request))
    store().finishTabRequest(tab.id, pendingId, response, { tests, extraction }, sent)
    if (!isWaiting) return
    if (auth.oauth2 !== tab.request.auth.oauth2) ctx.oauth.setToken(tab.id, auth.oauth2)
    if (!UNRECORDED_ERRORS.includes(response.error)) {
      const at = new Date().toISOString()
      const responseId = await ctx.keptResponses.keep(response, sent)
      if (responseId) store().markKeptResponse(tab.id, response, responseId)
      store().addToHistory(sent, historyCallOf(response, at, { responseId }), historyLimits())
    }
  }

  async function confirmedTab(tab, request, unverifiedServer) {
    if (!store().isRestricted && !(await ctx.protocols.mayRunCommand(request))) return
    if (!(await confirmProtected([request]))) return
    await executeTab(tab, request, unverifiedServer)
  }

  async function send(options) {
    const tab = activeTab()
    const unverifiedServer = options?.insecureTLS === true ? lastSent.get(tab.response)?.server : ''
    if (isFlowTab(tab)) {
      ctx.flows.run(tab.id)
      return
    }
    if (isSpecTab(tab)) return
    if (isSocketAddress(tab.request.url, activeVariables())) {
      ctx.sockets.openFromAddressBar(tab.id)
      return
    }
    if (tab.pendingId || sending.has(tab.id)) return
    const filled = viewOf(tab) === VIEW_VARIABLES ? filledForm(store(), tab.request, tab.formValues) : null
    if (filled && filled.problems.length > 0) {
      store().markFormAttempt(tab.id)
      return
    }
    sending.add(tab.id)
    try {
      await confirmedTab(tab, filled ? filled.request : tab.request, unverifiedServer)
    } finally {
      sending.delete(tab.id)
    }
  }

  const generateCode = attempt(TEXT.codeFailed, async () => {
    if (isGrpcRequest(activeTab().request)) throw new Error(TEXT.noGrpcCode)
    if (isMcpRequest(activeTab().request)) throw new Error(TEXT.noMcpCode)
    const prepared = await backend.prepare(withInheritance(store(), activeTab().request), activeVariables())
    const { curlOptionsOf, generateAllSnippets } = await import('../codegen/codeGenerator')
    const sent = lastSent.get(activeTab().response)
    const preparedSent = sent && await backend.prepare(withInheritance(store(), sent.request), sent.variables).catch(() => null)
    const differs = preparedSent && JSON.stringify(preparedSent) !== JSON.stringify(prepared)
    store().openCodeDialog(generateAllSnippets(prepared, curlOptionsOf(activeTab().request)), differs ? generateAllSnippets(preparedSent, curlOptionsOf(sent.request)) : null)
  })

  return { runExtractors, send, generateCode, cancel: () => cancelTab(activeTab()) }
}
