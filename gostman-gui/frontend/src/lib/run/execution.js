import { addsFileReads, hasActiveContent, readsFiles } from '../secrets/activeContent'
import { defaultExtractScope, enabledExtractors, isUsableResponse, parseExtractors, writesFrom } from '../request/chaining'
import { isPlainObject, parseJSON } from '../dataUtils'
import { isGrpcRequest } from '../grpc/grpc'
import { inheritedAuthSource, layersOf, lineageOf, withInheritance } from '../request/inheritance'
import { LOCAL_COMMAND_TEXT, needsApproval } from '../secrets/localCommands'
import { isLocalCommand, isMcpRequest } from '../mcp/mcp'
import { mcpOutputChecks } from '../mcp/mcpOutput'
import { withFreshToken } from '../auth/oauth'
import { withBoundedWait } from '../appearance/preferences'
import { RESTRICTED_ERROR, failureResponse } from '../response/response'
import { isStreamRequest } from '../realtime/sse'
import { transmitStream } from '../realtime/sseTransport'
import { countActiveAssertions } from '../scripting/assertions'
import { CHECK_RUN_TEXT } from '../request/checksText'
import { EXECUTION_TEXT } from './executionText'
import { consoleGroup } from '../response/consoleLog'
import { createContractChecker, linkFor } from '../specs/contractCheck'
import { addressHost, isPermittedHost } from '../scripting/destinations'
import { holdsBack, reasonFor } from '../scripting/flow'
import { MAX_SENDS, SEND_TIMEOUT_MS, extractAllowance } from '../scripting/limits'
import { errorLine } from '../scripting/console'
import { applyRequestEdits, extractInSandbox, requestSubject, responseSubject, runInSandbox } from '../scripting/sandbox'
import { acceptedCookies, scriptCookies } from '../scripting/scriptCookies'
import { scriptedRequest } from '../scripting/subjects'
import { rememberResolved } from '../secrets/resolvedSecrets'
import { UNAVAILABLE_ERROR } from '../response/responseError'
import { placeholderNames } from '../variables/placeholders'
import { withoutBodyComments } from '../json/jsonc'
import { blockedMessage, generatedTexts, generationsFor, sentVariables } from '../variables/requestVariables'
import { parseRows } from '../request/rows'
import { hasNamedRows, sentProblems, withoutGiven, writtenNames } from '../variables/variablesForm'
import { SECRETS_TEXT } from '../secrets/secretsText'
import { ENTRY_KINDS, exchangeEntry, scriptEntry, secretsEntry, withActivity } from '../response/timeline'
import { checkValues, environmentProblem, promptNames, referenceTargets, resolveLayers, scopeLayers, usedVariableNames } from '../variables/variableScopes'
import { ENVIRONMENT_TEXT } from '../variables/environmentText'
import { isPromptName } from '../variables/variableNames'
import { shownUrl } from '../shownUrl'
import { withSentRequest } from '../response/sentRequest'
import { sampleTransport } from '../response/sampleResponses'
import { isSampleRequest } from '../features/samples'
import { environmentFor, scriptLayersFor, selectScriptHosts, useAppStore, variableTextFor } from '../../store/appStore'

const CONFIG_ERROR = 'config'
const CANCELLED_ERROR = 'cancelled'
const SCRIPT_ERROR = 'script'

const store = () => useAppStore.getState()
const variablesText = (request, referenced) => variableTextFor(store(), request, referenced)
const hasText = (text) => text.trim() !== ''

function readVariables(request, referenced) {
  const parsed = parseJSON(variablesText(request, referenced), {})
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

const scriptHosts = () => selectScriptHosts(store())

async function runStage(stage, job, request, { send, trace, referenced, timeoutMs }) {
  const layers = scriptLayersFor(store(), request, referenced)
  const hosts = scriptHosts()
  const cookies = scriptCookies(store().cookies, hosts)
  const environment = environmentFor(store(), request)?.name ?? ''
  const run = await trace.timed(scriptEntry(stage), () => runInSandbox({ ...job, layers, cookies, environment }, send, timeoutMs))
  if (isPlainObject(run.writes)) store().applyVariableWrites(run.writes, request)
  if (Array.isArray(run.vaultNames) && run.vaultNames.length > 0) store().markVaultSecrets(run.vaultNames, request)
  const changed = acceptedCookies(run.cookies, hosts)
  if (changed.length > 0) store().storeCookies(changed)
  return { ...run, error: run.error ? `${stage}: ${run.error}` : '' }
}

const withAnswers = (request, answers) => ({ ...request, promptGiven: { ...request.promptGiven, ...answers } })

const offeredAnswer = (text) => (placeholderNames(text).some(isPromptName) ? '' : text)

const askNow = (request, referenced) => (names, isForRun) => {
  const known = readVariables(request, referenced)
  const defaults = Object.fromEntries(names.map((name) => [name, offeredAnswer(known[name] ?? '')]))
  const problemsOf = (answers) => requestVariableProblems(withAnswers(request, answers), referenced)
  return store().askVariables(names, defaults, isForRun, problemsOf)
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

async function withAskedValues(request, referenced, prompts) {
  const names = promptNames(withoutBodyComments(request)).filter((name) => !Object.hasOwn(request.promptGiven ?? {}, name))
  if (names.length === 0) return request
  const answers = await prompts(names, askNow(request, referenced))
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

const scriptTimeoutOf = (request) => lineageOf(store(), request.folderId)[0]?.settings.scriptTimeoutMs

const NO_OUTCOMES = { outcomes: [] }

export async function applyExtractors(request, response) {
  const extractors = parseExtractors(request.extractors)
  if (extractors.length === 0 || !isUsableResponse(response)) return null
  const enabled = enabledExtractors(extractors)
  const evaluated = enabled.length > 0 ? await extractInSandbox(enabled, response, extractAllowance(scriptTimeoutOf(request))) : NO_OUTCOMES
  if (evaluated.error) return { error: evaluated.error }
  const writes = writesFrom(enabled, evaluated.outcomes, defaultExtractScope(store().workspaceStatus.path))
  return { saved: store().applyVariableWrites(writes, request), written: Object.fromEntries(Object.entries(writes).map(([scope, values]) => [scope, Object.keys(values)])) }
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

const resolvedFor = (request, referenced) => resolveLayers(scopeLayers(store(), request, referenced))

const requestVariableProblems = (request, referenced) => (
  hasVariables(request) ? sentProblems(request, resolvedFor(request, referenced)) : []
)

const NO_VARIABLES = '{}'

async function withGeneratedValues(backend, request, referenced) {
  const resolved = resolvedFor(request, referenced)
  const pending = generationsFor(parseRows(request.vars), checkValues(resolved))
  if (pending.length === 0) return { request, resolved }
  const expanded = await backend.expand(pending.flatMap(({ placeholders }) => placeholders), NO_VARIABLES)
  const generated = { ...request, vars: sentVariables(request.vars, generatedTexts(pending, expanded)) }
  return withGeneratedValues(backend, generated, referenced)
}

async function checkedVariables(backend, request, referenced) {
  if (!hasVariables(request)) return { request, problems: [] }
  const generated = await withGeneratedValues(backend, request, referenced)
  return { request: generated.request, problems: sentProblems(generated.request, generated.resolved) }
}

async function resolveReferences(backend, request, lineage, trace) {
  const targets = referenceTargets(store(), request, namesInUse(lineage, request))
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

function transportFor(backend, request) {
  if (isSampleRequest(request)) return sampleTransport
  if (isGrpcRequest(request)) return backend.invokeGrpc
  if (isMcpRequest(request)) return backend.invokeMcp
  if (isStreamRequest(request)) return transmitStream(backend)
  return backend.send
}

async function renewAuth(backend, request, lineage, variables) {
  const source = inheritedAuthSource(request.auth, lineage)
  const environmentId = environmentFor(store(), request)?.id || ''
  if (!source) {
    const renewed = await withFreshToken(backend, request, variables, environmentId)
    return { request: renewed, outgoing: renewed }
  }
  const outgoing = await withFreshToken(backend, { ...request, auth: source.settings.auth }, variables, environmentId)
  if (outgoing.auth !== source.settings.auth) store().updateScopeSettings(source.id, { auth: outgoing.auth })
  return { request, outgoing }
}

async function resolveRequest(backend, original, lineage, trace, prompts) {
  const failure = (request, message, kind = CONFIG_ERROR) => ({ failure: { request, message, kind } })
  if (store().isRestricted && (hasActiveContent(original) || hasActiveInheritance(lineage))) return failure(original, EXECUTION_TEXT.restricted, RESTRICTED_ERROR)

  const brokenInheritance = environmentProblem(store(), original)
  if (brokenInheritance) return failure(original, ENVIRONMENT_TEXT.describeProblem(brokenInheritance))

  const plainProblems = requestVariableProblems(original)
  if (plainProblems.length > 0) return failure(original, blockedMessage(plainProblems))
  let referenced
  try {
    referenced = await resolveReferences(backend, original, lineage, trace)
  } catch (error) {
    return failure(original, error.message, error.kind)
  }
  const early = await withAskedValues(original, referenced, prompts)
  if (early === null) return failure(original, EXECUTION_TEXT.promptDeclined, CANCELLED_ERROR)
  let checked
  try {
    checked = await checkedVariables(backend, early, referenced)
  } catch (error) {
    return failure(early, error.message)
  }
  if (checked.problems.length > 0) return failure(checked.request, blockedMessage(checked.problems))
  return { request: checked.request, referenced }
}

export async function prepareOutgoing(backend, original) {
  const lineage = lineageOf(store(), original.folderId)
  const resolved = await resolveRequest(backend, original, lineage, createTrace(), askEveryTime)
  if (resolved.failure) return { error: resolved.failure.message, kind: resolved.failure.kind }
  const variables = variablesText(resolved.request, resolved.referenced)
  try {
    const renewal = await renewAuth(backend, resolved.request, lineage, variables)
    return { request: withInheritance(store(), renewal.outgoing), variables, referenced: resolved.referenced, auth: renewal.request.auth }
  } catch (error) {
    return { error: error.message, kind: CONFIG_ERROR }
  }
}

let scriptSends = 0
let consoleSequence = 0

function createScriptSender(backend, trace, givenEnvironmentId) {
  let sent = 0
  return async (target) => {
    if (sent >= MAX_SENDS) throw new Error(EXECUTION_TEXT.sendLimit(MAX_SENDS))
    sent += 1
    const { requests } = store()
    const request = { ...scriptedRequest(target, requests), givenEnvironmentId }
    if (typeof target !== 'string' && readsFiles(request)) throw new Error(EXECUTION_TEXT.scriptFileReads)
    const timed = { ...request, options: { ...request.options, timeoutMs: request.options.timeoutMs > 0 ? request.options.timeoutMs : SEND_TIMEOUT_MS, noFollowRedirects: true } }
    const variables = variablesText(timed, {})
    const host = addressHost(timed.url, variables)
    if (host === '') throw new Error(EXECUTION_TEXT.unusableAddress)
    if (!isPermittedHost(host, scriptHosts())) {
      throw new Error(EXECUTION_TEXT.hostNotPermitted(host))
    }
    scriptSends += 1
    const sendId = `script-${scriptSends}`
    const transmit = () => transportFor(backend, timed)(sendId, timed, variables, store().cookies)
    const response = await trace.timed(exchangeEntry(ENTRY_KINDS.SEND, timed), transmit)
    if (response.error) throw new Error(response.body)
    return JSON.stringify(responseSubject(response))
  }
}

export function createExecutor(backend, { boundWaits = false } = {}) {
  const checkContract = createContractChecker(backend)
  const sentAs = boundWaits ? withBoundedWait : (request) => request

  const perform = async (original, sendId, runs, trace, prompts) => {
    const stop = (request, message, kind = CONFIG_ERROR) => ({
      auth: request.auth,
      response: failureResponse(kind, message),
      tests: report(runs),
      extraction: null,
    })

    const lineage = lineageOf(store(), original.folderId)
    const resolved = await resolveRequest(backend, original, lineage, trace, prompts)
    if (resolved.failure) return stop(resolved.failure.request, resolved.failure.message, resolved.failure.kind)
    let request = resolved.request
    const { referenced } = resolved
    const context = { send: createScriptSender(backend, trace, original.givenEnvironmentId), trace, referenced, timeoutMs: lineage[0]?.settings.scriptTimeoutMs }

    const inherited = layersOf(lineage)
    const preRequestSteps = preSteps(lineage, request)
    const modules = await loadModules(backend, [...preRequestSteps, ...postSteps(lineage, request)])

    for (const step of preRequestSteps) {
      const pre = await runStage(step.label, { script: step.script, request: requestSubject(request, inherited), modules }, request, context)
      runs.push(pre)
      request = withoutGiven(request, writtenNames(pre.writes))
      if (pre.error) return stop(request, pre.error, SCRIPT_ERROR)
      if (holdsBack(pre.flow)) return { ...stop(request, reasonFor(pre.flow)), skipped: reasonFor(pre.flow) }
      request = applyRequestEdits(request, pre.request, inherited)
      if (addsFileReads(original, request)) return stop(request, EXECUTION_TEXT.scriptFileReads, SCRIPT_ERROR)
    }

    const late = await withAskedValues(request, referenced, prompts)
    if (late === null) return stop(request, EXECUTION_TEXT.promptDeclined, CANCELLED_ERROR)
    request = late
    const scriptedProblems = preRequestSteps.length > 0 ? requestVariableProblems(request, referenced) : []
    if (scriptedProblems.length > 0) return stop(request, blockedMessage(scriptedProblems))

    let renewal
    try {
      renewal = await renewAuth(backend, request, lineage, variablesText(request, referenced))
    } catch (error) {
      return stop(request, error.message)
    }
    request = renewal.request
    const { outgoing } = renewal

    if (isLocalCommand(outgoing) && needsApproval(backend, outgoing, variablesText(outgoing))) return stop(request, LOCAL_COMMAND_TEXT.notApproved)

    const transmit = () => transportFor(backend, outgoing)(sendId, sentAs(withInheritance(store(), outgoing)), variablesText(request, referenced), store().cookies)
    const response = await trace.timed(exchangeEntry(ENTRY_KINDS.REQUEST, outgoing), transmit)
    let contractRun = null
    if (!outgoing.options?.discardCookies) store().storeCookies(response.cookies || [])
    const extraction = await applyExtractors(request, response)
    if (extraction?.error) runs.push(extractionRun(extraction))
    request = withoutGiven(request, writtenNames(extraction?.written))

    if (isUsableResponse(response)) {
      for (const step of postSteps(lineage, request)) {
        const post = await runStage(step.label, {
          script: step.script,
          assertions: step.assertions,
          request: requestSubject(request, inherited),
          response: responseSubject(response),
          modules,
        }, request, context)
        runs.push(post)
        request = withoutGiven(request, writtenNames(post.writes))
      }
      contractRun = await checkContract(linkFor(store().specLinks, lineage), request, response)
      runs.push(contractRun)
      runs.push(outputRun(response))
    }
    const layers = resolveLayers(scopeLayers(store(), request, referenced))
    const resolvedUrl = shownUrl(response.url, layers, outgoing.auth)
    const environment = environmentFor(store(), request)?.name ?? ''
    return { auth: request.auth, response: withSentRequest(response, { resolved: layers, auth: outgoing.auth, environment }), tests: report(runs), extraction, resolvedUrl, operation: contractRun?.operation || '', spec: contractRun?.spec || '', sent: { request: outgoing, variables: variablesText(request, referenced) } }
  }

  return async function execute(original, sendId, prompts = askEveryTime) {
    const runs = []
    const trace = createTrace()
    const outcome = await perform(original, sendId, runs, trace, prompts)
    const logs = runs.flatMap((run) => run.logs)
    if (logs.length > 0) store().appendConsole(consoleGroup(original, logs, ++consoleSequence))
    return { ...outcome, response: withActivity(outcome.response, trace.entries) }
  }
}
