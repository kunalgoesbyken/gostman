import { addsFileReads, hasActiveContent, readsFiles } from '../secrets/activeContent'
import { defaultExtractScope, enabledExtractors, isUsableResponse, parseExtractors, writesFrom } from '../request/chaining'
import { isPlainObject, parseJSON } from '../dataUtils'
import { isGrpcRequest } from '../grpc/grpc'
import { inheritedAuthSource, layersOf, lineageOf, withInheritance } from '../request/inheritance'
import { LOCAL_COMMAND_TEXT, needsApproval } from '../secrets/localCommands'
import { isLocalCommand, isMcpRequest } from '../mcp/mcp'
import { mcpOutputChecks } from '../mcp/mcpOutput'
import { isRefusedToken, sentToken, withFreshToken, withRenewedToken } from '../auth/oauth'
import { withBoundedWait } from '../appearance/preferences'
import { RESTRICTED_ERROR, failureResponse } from '../response/response'
import { isStreamRequest } from '../realtime/sse'
import { transmitStream } from '../realtime/sseTransport'
import { countActiveAssertions } from '../scripting/assertions'
import { CHECK_RUN_TEXT } from '../request/checksText'
import { EXECUTION_TEXT } from './executionText'
import { consoleGroup } from '../response/consoleLog'
import { createContractChecker, linkFor } from '../specs/contractCheck'
import { addressHost, isPermittedHost, serverOf } from '../scripting/destinations'
import { holdsBack, reasonFor } from '../scripting/flow'
import { MAX_SENDS, SEND_TIMEOUT_MS, extractAllowance } from '../scripting/limits'
import { errorLine, warnLine } from '../scripting/console'
import { drawDynamics } from '../scripting/dynamics'
import { applyRequestEdits, extractInSandbox, requestSubject, responseSubject, runInSandbox } from '../scripting/sandbox'
import { acceptedCookies, scriptCookies } from '../scripting/scriptCookies'
import { scriptedRequest } from '../scripting/subjects'
import { rememberResolved } from '../secrets/resolvedSecrets'
import { SIGN_IN_ERROR, UNAVAILABLE_ERROR, incompleteTextOf } from '../response/responseError'
import { placeholderNames } from '../variables/placeholders'
import { withoutBodyComments } from '../json/jsonc'
import { blockedMessage, generatedTexts, generationsFor, sentVariables } from '../variables/requestVariables'
import { parseRows } from '../request/rows'
import { hasNamedRows, sentProblems, withoutGiven, writtenNames } from '../variables/variablesForm'
import { SECRETS_TEXT } from '../secrets/secretsText'
import { ENTRY_KINDS, exchangeEntry, scriptEntry, secretsEntry, withActivity } from '../response/timeline'
import { answerProblems, emptyRequiredNames, emptySecretNames } from '../variables/variableEntryChecks'
import { detailsOf } from '../variables/variableDetails'
import { checkValues, environmentProblem, promptNames, referenceTargets, resolveLayers, scopeLayers, usedVariableNames } from '../variables/variableScopes'
import { ENVIRONMENT_TEXT } from '../variables/environmentText'
import { isPromptName } from '../variables/variableNames'
import { shownUrl } from '../shownUrl'
import { withSentRequest } from '../response/sentRequest'
import { sampleTransport } from '../response/sampleResponses'
import { isSampleRequest } from '../features/samples'
import { environmentFor, scriptLayersFor, selectScriptHosts, variableTextFor } from '../../store/selectors'
import { EMPTY_VARIABLES } from '../variables/variableMerge'

const CONFIG_ERROR = 'config'
const CANCELLED_ERROR = 'cancelled'
const SCRIPT_ERROR = 'script'

const executions = new Map()

export function cancelExecution(backend, sendId) {
  executions.get(sendId)?.abort()
  backend.cancel(sendId)
}

const variablesText = (state, request, referenced) => variableTextFor(state(), request, referenced)

const withoutVerification = (request, server) => ({ ...request, options: { ...request.options, insecureTLS: true, insecureServer: server } })

const hasText = (text) => text.trim() !== ''

function readVariables(state, request, referenced) {
  const parsed = parseJSON(variablesText(state, request, referenced), {})
  return isPlainObject(parsed) ? parsed : {}
}

function createTrace() {
  const origin = performance.now()
  const entries = []
  const now = () => performance.now() - origin
  const timed = async (record, work) => {
    const startMs = now()
    const result = await work()
    entries.push(record(result, startMs, now()))
    return result
  }
  return { entries, timed }
}

const scriptHosts = (state) => selectScriptHosts(state())

async function runStage(stage, job, request, { backend, state, send, trace, referenced, timeoutMs, signal }) {
  const layers = scriptLayersFor(state(), request, referenced)
  const hosts = scriptHosts(state)
  const cookies = scriptCookies(state().cookies, hosts)
  const environment = environmentFor(state(), request)?.name ?? ''
  const drawn = await drawDynamics((texts, variables) => backend.expand(texts, variables), job.script ?? '', layers)
  const sandboxRun = await trace.timed(scriptEntry(stage), () => runInSandbox({ ...job, layers, cookies, environment, drawn }, send, timeoutMs, signal))
  const run = { ...sandboxRun, logs: [...(sandboxRun.logs ?? []), ...send.takeRefusals().map((host) => warnLine(EXECUTION_TEXT.hostNotPermitted(host)))] }
  if (isPlainObject(run.writes)) state().applyVariableWrites(run.writes, request)
  if (Array.isArray(run.vaultNames) && run.vaultNames.length > 0) state().markVaultSecrets(run.vaultNames, request)
  const changed = acceptedCookies(run.cookies, hosts)
  if (changed.length > 0) state().storeCookies(changed)
  return { ...run, error: run.error ? `${stage}: ${run.error}` : '' }
}

const withAnswers = (request, answers) => ({ ...request, promptGiven: { ...request.promptGiven, ...answers } })

const offeredAnswer = (text) => (placeholderNames(text).some(isPromptName) ? '' : text)

const promptDetails = (state, request, referenced, names) => {
  const resolved = resolvedFor(state, request, referenced)
  return Object.fromEntries(names.filter((name) => resolved.has(name)).map((name) => [name, detailsOf(resolved.get(name))]).filter(([, details]) => Object.keys(details).length > 0))
}

const askNow = (state, request, referenced) => (names, isForRun) => {
  const known = readVariables(state, request, referenced)
  const defaults = Object.fromEntries(names.map((name) => [name, offeredAnswer(known[name] ?? '')]))
  const details = promptDetails(state, request, referenced, names)
  const problemsOf = (answers) => [...answerProblems(details, answers), ...requestVariableProblems(state, withAnswers(request, answers), referenced)]
  return state().askVariables(names, defaults, details, isForRun, problemsOf)
}

const askEveryTime = (names, ask) => ask(names, false)

export function rememberPrompts() {
  const values = {}
  let isDeclined = false
  let turn = Promise.resolve()

  const answer = async (names, ask) => {
    if (isDeclined) return null
    const missing = names.filter((name) => !Object.hasOwn(values, name))
    if (missing.length > 0) {
      const given = await ask(missing, true)
      if (given === null) {
        isDeclined = true
        return null
      }
      Object.assign(values, given)
    }
    return Object.fromEntries(names.map((name) => [name, values[name]]))
  }

  return (names, ask) => {
    const next = turn.then(() => answer(names, ask))
    turn = next.catch(() => undefined)
    return next
  }
}

async function withAskedValues(state, request, referenced, prompts) {
  const names = promptNames(withoutBodyComments(request)).filter((name) => !Object.hasOwn(request.promptGiven ?? {}, name))
  if (names.length === 0) return request
  const answers = await prompts(names, askNow(state, request, referenced))
  return answers === null ? null : withAnswers(request, answers)
}

const NO_FLOW = { action: '', target: '' }

const lastFlow = (runs) => runs.map((run) => run.flow).filter((flow) => flow?.action).pop() ?? NO_FLOW

const report = (runs) => ({
  flow: lastFlow(runs),
  visualization: runs.map((run) => run.visualization).filter(Boolean).pop() ?? '',
  results: runs.flatMap((run) => run.tests),
  logs: runs.flatMap((run) => run.logs),
  error: runs.map((run) => run.error).filter(Boolean).join('\n'),
  notes: runs.map((run) => run.note).filter(Boolean),
})

const scriptTimeoutOf = (state, request) => lineageOf(state(), request.folderId)[0]?.settings.scriptTimeoutMs

const NO_OUTCOMES = { outcomes: [] }

export async function applyExtractors(state, request, response) {
  const extractors = parseExtractors(request.extractors)
  if (extractors.length === 0 || !isUsableResponse(response)) return null
  const enabled = enabledExtractors(extractors)
  const evaluated = enabled.length > 0 ? await extractInSandbox(enabled, response, extractAllowance(scriptTimeoutOf(state, request))) : NO_OUTCOMES
  if (evaluated.error) return { error: evaluated.error }
  const fallbackScope = defaultExtractScope(state().workspaceStatus.path)
  const writes = writesFrom(enabled, evaluated.outcomes, fallbackScope)
  const missed = enabled.flatMap((extractor, index) => (evaluated.outcomes[index].reason ? [{ name: extractor.name, scope: extractor.scope || fallbackScope, reason: evaluated.outcomes[index].reason }] : []))
  return { saved: state().applyVariableWrites(writes, request), written: Object.fromEntries(Object.entries(writes).map(([scope, values]) => [scope, Object.keys(values)])), missed }
}

const outputRun = (response) => ({ tests: mcpOutputChecks(response), logs: [], error: '' })

const extractionRun = (extraction) => ({ tests: [], logs: [errorLine(extraction.error)], error: extraction.error })

const scopeLabel = (stage, name) => EXECUTION_TEXT.scopeLabel(stage, name)

const preSteps = (lineage, request) => [
  ...lineage.map(({ name, settings }) => ({ label: scopeLabel(EXECUTION_TEXT.preRequest, name), script: settings.preScript })),
  { label: EXECUTION_TEXT.preRequest, script: request.preScript },
].filter((step) => hasText(step.script))

const postLabel = (script) => (hasText(script) ? EXECUTION_TEXT.postResponse : CHECK_RUN_TEXT.stage)

const postSteps = (lineage, request) => [
  { label: postLabel(request.postScript), script: request.postScript, assertions: request.assertions },
  ...[...lineage].reverse().map(({ name, settings }) => ({
    label: scopeLabel(postLabel(settings.postScript), name),
    script: settings.postScript,
    assertions: settings.assertions,
  })),
].filter((step) => hasText(step.script) || countActiveAssertions(step.assertions) > 0)

const hasActiveInheritance = (lineage) => lineage.some(({ settings }) => hasActiveContent(settings))

const runsScripts = (lineage, request) => [...preSteps(lineage, request), ...postSteps(lineage, request)].some((step) => hasText(step.script))

const namesInUse = (lineage, request) => (
  runsScripts(lineage, request) ? undefined : usedVariableNames([withoutBodyComments(request), lineage.map(({ settings }) => settings)])
)

const hasVariables = (request) => hasNamedRows(parseRows(request.vars))

const resolvedFor = (state, request, referenced) => resolveLayers(scopeLayers(state(), request, referenced))

const requestVariableProblems = (state, request, referenced) => (
  hasVariables(request) ? sentProblems(request, resolvedFor(state, request, referenced)) : []
)

async function withGeneratedValues(backend, state, request, referenced) {
  const resolved = resolvedFor(state, request, referenced)
  const pending = generationsFor(parseRows(request.vars), checkValues(resolved))
  if (pending.length === 0) return { request, resolved }
  const expanded = await backend.expand(pending.flatMap(({ placeholders }) => placeholders), EMPTY_VARIABLES)
  const generated = { ...request, vars: sentVariables(request.vars, generatedTexts(pending, expanded)) }
  return withGeneratedValues(backend, state, generated, referenced)
}

async function checkedVariables(backend, state, request, referenced) {
  if (!hasVariables(request)) return { request, problems: [] }
  const generated = await withGeneratedValues(backend, state, request, referenced)
  return { request: generated.request, problems: sentProblems(generated.request, generated.resolved) }
}

async function resolveReferences(backend, state, request, lineage, trace) {
  const targets = referenceTargets(state(), request, namesInUse(lineage, request))
  if (Object.keys(targets).length === 0) return {}
  if (!backend.secrets) throw Object.assign(new Error(SECRETS_TEXT.desktopOnly), { kind: UNAVAILABLE_ERROR })
  const resolved = await trace.timed(secretsEntry(targets), () => backend.secrets.resolve(targets))
  rememberResolved(resolved)
  return resolved
}

const REQUIRE_CALL = 'require('

async function loadModules(backend, steps) {
  if (!backend.storage?.scriptModules || !steps.some((step) => step.script?.includes(REQUIRE_CALL))) return {}
  try {
    return await backend.storage.scriptModules()
  } catch {
    return {}
  }
}

const isPlainSend = (request) => ![isSampleRequest, isGrpcRequest, isMcpRequest, isStreamRequest].some((isOther) => isOther(request))

function transportFor(backend, request, onProgress) {
  if (isSampleRequest(request)) return sampleTransport
  if (isGrpcRequest(request)) return backend.invokeGrpc
  if (isMcpRequest(request)) return backend.invokeMcp
  if (isStreamRequest(request)) return transmitStream(backend)
  if (onProgress && backend.sendLive) return (sendId, outgoing, variables, cookies) => backend.sendLive(sendId, outgoing, variables, cookies, onProgress)
  return backend.send
}

async function renewAuth(backend, state, request, lineage, variables, renew = withFreshToken) {
  const source = inheritedAuthSource(request.auth, lineage)
  const environmentId = environmentFor(state(), request)?.id || ''
  if (!source) {
    const renewed = await renew(backend, request, variables, environmentId)
    return { request: renewed, outgoing: renewed, isRenewed: renewed !== request, environmentId }
  }
  const outgoing = await renew(backend, { ...request, auth: source.settings.auth }, variables, environmentId)
  const isRenewed = outgoing.auth !== source.settings.auth
  if (isRenewed) state().updateScopeSettings(source.id, { auth: outgoing.auth })
  return { request, outgoing, isRenewed, environmentId }
}

const authFailureKind = (error) => (error.kind === SIGN_IN_ERROR ? SIGN_IN_ERROR : CONFIG_ERROR)

async function resolveRequest(backend, state, original, lineage, trace, prompts) {
  const failure = (request, message, kind = CONFIG_ERROR) => ({ failure: { request, message, kind } })
  if (state().isRestricted && (hasActiveContent(original) || hasActiveInheritance(lineage))) return failure(original, EXECUTION_TEXT.restricted, RESTRICTED_ERROR)

  const brokenInheritance = environmentProblem(state(), original)
  if (brokenInheritance) return failure(original, ENVIRONMENT_TEXT.describeProblem(brokenInheritance))

  const plainProblems = requestVariableProblems(state, original)
  if (plainProblems.length > 0) return failure(original, blockedMessage(plainProblems))
  let referenced
  try {
    referenced = await resolveReferences(backend, state, original, lineage, trace)
  } catch (error) {
    return failure(original, error.message, error.kind)
  }
  const early = await withAskedValues(state, original, referenced, prompts)
  if (early === null) return failure(original, EXECUTION_TEXT.promptDeclined, CANCELLED_ERROR)
  let checked
  try {
    checked = await checkedVariables(backend, state, early, referenced)
  } catch (error) {
    return failure(early, error.message)
  }
  if (checked.problems.length > 0) return failure(checked.request, blockedMessage(checked.problems))
  return { request: checked.request, referenced }
}

export async function prepareOutgoing(backend, state, original) {
  const lineage = lineageOf(state(), original.folderId)
  const resolved = await resolveRequest(backend, state, original, lineage, createTrace(), askEveryTime)
  if (resolved.failure) return { error: resolved.failure.message, kind: resolved.failure.kind }
  const variables = variablesText(state, resolved.request, resolved.referenced)
  try {
    const renewal = await renewAuth(backend, state, resolved.request, lineage, variables)
    return { request: withInheritance(state(), renewal.outgoing), variables, referenced: resolved.referenced, auth: renewal.request.auth }
  } catch (error) {
    return { error: error.message, kind: authFailureKind(error) }
  }
}

let scriptSends = 0
let consoleSequence = 0

function createScriptSender(backend, state, trace, givenEnvironmentId) {
  let sent = 0
  const refused = new Set()
  const send = async (target, signal) => {
    if (signal.aborted) throw new Error(EXECUTION_TEXT.cancelled)
    if (sent >= MAX_SENDS) throw new Error(EXECUTION_TEXT.sendLimit(MAX_SENDS))
    sent += 1
    const { requests } = state()
    const request = { ...scriptedRequest(target, requests), givenEnvironmentId }
    if (typeof target !== 'string' && readsFiles(request)) throw new Error(EXECUTION_TEXT.scriptFileReads)
    const timed = { ...request, options: { ...request.options, timeoutMs: request.options.timeoutMs > 0 ? request.options.timeoutMs : SEND_TIMEOUT_MS, noFollowRedirects: true } }
    const variables = variablesText(state, timed, {})
    const host = addressHost(timed.url, variables)
    if (host === '') throw new Error(EXECUTION_TEXT.unusableAddress)
    if (!isPermittedHost(host, scriptHosts(state))) {
      refused.add(host)
      throw new Error(EXECUTION_TEXT.hostNotPermitted(host))
    }
    scriptSends += 1
    const sendId = `script-${scriptSends}`
    const cancelSend = () => backend.cancel(sendId)
    signal.addEventListener('abort', cancelSend, { once: true })
    const transmit = () => transportFor(backend, timed)(sendId, timed, variables, state().cookies)
    let response
    try {
      response = await trace.timed(exchangeEntry(ENTRY_KINDS.SEND, timed), transmit)
    } finally {
      signal.removeEventListener('abort', cancelSend)
    }
    if (response.error) throw new Error(response.body)
    if (response.incomplete) throw new Error(incompleteTextOf(response))
    return JSON.stringify(responseSubject(response))
  }
  send.takeRefusals = () => {
    const hosts = [...refused]
    refused.clear()
    return hosts
  }
  return send
}

const stopWith = (runs, request, message, kind = CONFIG_ERROR) => ({
  auth: request.auth,
  response: failureResponse(kind, message),
  tests: report(runs),
  extraction: null,
})

const cancelledWith = (runs, request) => stopWith(runs, request, EXECUTION_TEXT.cancelled, CANCELLED_ERROR)

export function createExecutor(backend, { state, boundWaits = false }) {
  const checkContract = createContractChecker(backend)
  const sentAs = boundWaits ? withBoundedWait : (request) => request

  const runPreSteps = async (job, steps, request) => {
    const { original, runs, signal, context, inherited, modules } = job
    let current = request
    for (const step of steps) {
      const pre = await runStage(step.label, { script: step.script, request: requestSubject(current, inherited), modules }, current, context)
      runs.push(pre)
      if (signal.aborted) return { outcome: cancelledWith(runs, current) }
      current = withoutGiven(current, writtenNames(pre.writes))
      if (pre.error) return { outcome: stopWith(runs, current, pre.error, SCRIPT_ERROR) }
      if (holdsBack(pre.flow)) return { outcome: { ...stopWith(runs, current, reasonFor(pre.flow)), skipped: reasonFor(pre.flow) } }
      current = applyRequestEdits(current, pre.request, inherited)
      if (addsFileReads(original, current)) return { outcome: stopWith(runs, current, EXECUTION_TEXT.scriptFileReads, SCRIPT_ERROR) }
    }
    return { request: current }
  }

  const sendWithAuth = async (job, request) => {
    const { original, sendId, runs, signal, onProgress, lineage, referenced } = job
    let renewal
    try {
      renewal = await renewAuth(backend, state, request, lineage, variablesText(state, request, referenced))
    } catch (error) {
      return { outcome: stopWith(runs, request, error.message, authFailureKind(error)) }
    }
    if (signal.aborted) return { outcome: cancelledWith(runs, request) }
    let current = renewal.request
    let { outgoing } = renewal

    if (isLocalCommand(outgoing) && needsApproval(backend, outgoing, variablesText(state, outgoing))) return { outcome: stopWith(runs, current, LOCAL_COMMAND_TEXT.notApproved) }

    const server = serverOf(outgoing.url, variablesText(state, current, referenced))
    const isUnverified = Boolean(original.unverifiedServer) && server === original.unverifiedServer
    const exchange = async (target) => {
      const transmitted = isUnverified ? withoutVerification(target, server) : target
      const transmit = () => transportFor(backend, target, onProgress)(sendId, sentAs(withInheritance(state(), transmitted)), variablesText(state, current, referenced), state().cookies)
      const received = await job.trace.timed(exchangeEntry(ENTRY_KINDS.REQUEST, target), transmit)
      if (!target.options?.discardCookies) state().storeCookies(received.cookies || [])
      return received
    }
    let response = await exchange(outgoing)
    let isTokenNew = renewal.isRenewed
    const isSameEnvironment = () => (environmentFor(state(), current)?.id || '') === renewal.environmentId
    if (!isTokenNew && isSameEnvironment() && isPlainSend(outgoing) && isRefusedToken(outgoing, response)) {
      try {
        const refused = sentToken(outgoing.auth.oauth2)
        const renewWithoutRepeating = (api, unsent, variables, environmentId) => withRenewedToken(api, unsent, variables, environmentId, refused)
        renewal = await renewAuth(backend, state, current, lineageOf(state(), original.folderId), variablesText(state, current, referenced), renewWithoutRepeating)
      } catch (error) {
        return { outcome: stopWith(runs, current, error.message, authFailureKind(error)) }
      }
      if (signal.aborted) return { outcome: cancelledWith(runs, current) }
      if (isSameEnvironment()) {
        current = renewal.request
        outgoing = renewal.outgoing
        isTokenNew = true
        response = await exchange(outgoing)
      }
    }
    return { request: current, outgoing, response, isTokenNew, server, isUnverified }
  }

  const runPostSteps = async (job, request, response) => {
    const { runs, signal, lineage, context, inherited, modules } = job
    let current = request
    let contractRun = null
    if (isUsableResponse(response) && !(signal.aborted && response.incomplete)) {
      for (const step of postSteps(lineage, current)) {
        const post = await runStage(step.label, {
          script: response.incomplete ? '' : step.script,
          assertions: step.assertions,
          request: requestSubject(current, inherited),
          response: responseSubject(response),
          modules,
        }, current, context)
        runs.push(post)
        current = withoutGiven(current, writtenNames(post.writes))
      }
      contractRun = await checkContract(linkFor(state().specLinks, lineage), current, response)
      runs.push(contractRun)
      runs.push(outputRun(response))
    }
    return { request: current, contractRun }
  }

  const outcomeOf = (job, { request, outgoing, response, extraction, contractRun, isTokenNew, server, isUnverified }) => {
    const { runs, lineage, referenced } = job
    const layers = resolveLayers(scopeLayers(state(), request, referenced))
    const used = usedVariableNames([withoutBodyComments(request), lineage.map(({ settings }) => settings)])
    const requiredEmpty = emptyRequiredNames(layers, used)
    const emptySecrets = emptySecretNames(layers, used)
    const resolvedUrl = shownUrl(response.url, layers, outgoing.auth)
    const environment = environmentFor(state(), request)?.name ?? ''
    return { auth: request.auth, response: { ...withSentRequest(response, { resolved: layers, auth: outgoing.auth, environment }), ...(requiredEmpty.length > 0 && { requiredEmpty }), ...(emptySecrets.length > 0 && { emptySecrets }), ...(isTokenNew && { tokenRenewed: true }) }, tests: report(runs), extraction, resolvedUrl, operation: contractRun?.operation || '', spec: contractRun?.spec || '', sent: { request: outgoing, variables: variablesText(state, request, referenced), server, isUnverified } }
  }

  const perform = async (original, sendId, runs, trace, prompts, signal, onProgress) => {
    const lineage = lineageOf(state(), original.folderId)
    const resolved = await resolveRequest(backend, state, original, lineage, trace, prompts)
    if (resolved.failure) return stopWith(runs, resolved.failure.request, resolved.failure.message, resolved.failure.kind)
    let request = resolved.request
    if (signal.aborted) return cancelledWith(runs, request)
    const { referenced } = resolved
    const context = { backend, state, send: createScriptSender(backend, state, trace, original.givenEnvironmentId), trace, referenced, timeoutMs: lineage[0]?.settings.scriptTimeoutMs, signal }

    const inherited = layersOf(lineage)
    const preRequestSteps = preSteps(lineage, request)
    const modules = await loadModules(backend, [...preRequestSteps, ...postSteps(lineage, request)])
    const job = { original, sendId, runs, trace, signal, onProgress, lineage, referenced, context, inherited, modules }

    const scripted = await runPreSteps(job, preRequestSteps, request)
    if (scripted.outcome) return scripted.outcome
    request = scripted.request

    const late = await withAskedValues(state, request, referenced, prompts)
    if (late === null) return stopWith(runs, request, EXECUTION_TEXT.promptDeclined, CANCELLED_ERROR)
    if (signal.aborted) return cancelledWith(runs, request)
    request = late
    const scriptedProblems = preRequestSteps.length > 0 ? requestVariableProblems(state, request, referenced) : []
    if (scriptedProblems.length > 0) return stopWith(runs, request, blockedMessage(scriptedProblems))

    const sent = await sendWithAuth(job, request)
    if (sent.outcome) return sent.outcome
    const { response } = sent
    request = sent.request
    const extraction = response.incomplete ? null : await applyExtractors(state, request, response)
    if (extraction?.error) runs.push(extractionRun(extraction))
    request = withoutGiven(request, writtenNames(extraction?.written))

    const posted = await runPostSteps(job, request, response)
    return outcomeOf(job, { ...sent, request: posted.request, extraction, contractRun: posted.contractRun })
  }

  return async function execute(original, sendId, prompts = askEveryTime, onProgress = null) {
    const runs = []
    const trace = createTrace()
    const controller = new AbortController()
    executions.set(sendId, controller)
    let outcome
    try {
      outcome = await perform(original, sendId, runs, trace, prompts, controller.signal, onProgress)
    } finally {
      if (executions.get(sendId) === controller) executions.delete(sendId)
    }
    const logs = runs.flatMap((run) => run.logs)
    if (logs.length > 0) state().appendConsole(consoleGroup(original, logs, ++consoleSequence))
    return { ...outcome, response: withActivity(outcome.response, trace.entries) }
  }
}
