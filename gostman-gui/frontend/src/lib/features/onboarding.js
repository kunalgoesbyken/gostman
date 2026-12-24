import { callsOf } from '../response/callHistory'
import { isSampleRequest } from './samples'
import { isActiveAssertion, parseAssertions } from '../scripting/assertions'
import { readStoredJSON, writeStored } from '../storage/storage'
import { sourceName } from '../variables/callNames'
import { findReferences } from '../variables/variables'
import { asText, environmentEntries } from '../variables/variableScopes'

const STORAGE_KEY = 'gostman.onboarding'

export const STEP_SEND = 'send'
export const STEP_SAVE = 'save'
export const STEP_VARIABLE = 'variable'
export const STEP_CHECK = 'check'
export const STEP_RUN = 'run'
export const STEP_EXPLORE = 'explore'

const RETIRED_SAMPLE_REQUEST_ID = '1'
const PLACEHOLDER_OPEN = '{{'

const isOwnRequest = (request) => request.id !== RETIRED_SAMPLE_REQUEST_ID && !isSampleRequest(request)

const gotResponse = (entry) => callsOf(entry).some((call) => !call.noResponse)

const isSet = ({ value, secret, ref, enabled }) => enabled && (secret || Boolean(ref) || asText(value).trim() !== '')

const folderHolders = (folder) => [{ variables: folder.variables }, { variables: folder.collectionVariables, meta: folder.collectionVariablesMeta }]

function setVariableNames(state) {
  const holders = [{ variables: state.collectionVariables, meta: state.collectionVariablesMeta }, ...state.folders.flatMap(folderHolders), ...state.environments, ...state.globalEnvironments]
  return new Set(holders.flatMap((holder) => environmentEntries(holder).filter(isSet).map((entry) => entry.name)))
}

const collectNames = (value, found) => {
  if (typeof value === 'string') {
    if (value.includes(PLACEHOLDER_OPEN)) findReferences(value).forEach((reference) => found.add(sourceName(reference.name)))
  } else if (value !== null && typeof value === 'object') {
    Object.values(value).forEach((inner) => collectNames(inner, found))
  }
  return found
}

const namesByRequest = new WeakMap()

const namesIn = (request) => {
  if (!namesByRequest.has(request)) namesByRequest.set(request, collectNames(request, new Set()))
  return namesByRequest.get(request)
}

function usesSetVariable(state) {
  const names = setVariableNames(state)
  if (names.size === 0) return false
  const wanted = [...names]
  return state.requests.some((request) => isOwnRequest(request) && wanted.some((name) => namesIn(request).has(name)))
}

const checkByRequest = new WeakMap()

const hasCheck = (request) => {
  if (!checkByRequest.has(request)) {
    checkByRequest.set(request, parseAssertions(request.assertions).some(isActiveAssertion) || request.postScript.trim() !== '')
  }
  return checkByRequest.get(request)
}

const COMPLETION = {
  [STEP_SEND]: (state) => state.requestHistory.some(gotResponse),
  [STEP_SAVE]: (state) => state.requests.some(isOwnRequest),
  [STEP_VARIABLE]: usesSetVariable,
  [STEP_CHECK]: (state) => state.requests.some((request) => isOwnRequest(request) && hasCheck(request)),
  [STEP_RUN]: (state) => state.onboardingSteps.includes(STEP_RUN),
  [STEP_EXPLORE]: (state) => state.onboardingSteps.includes(STEP_EXPLORE),
}

const STEP_IDS = Object.keys(COMPLETION)

export function onboardingProgress(state) {
  const steps = STEP_IDS.map((id) => ({ id, isDone: COMPLETION[id](state) }))
  const doneCount = steps.filter((step) => step.isDone).length
  return {
    steps,
    doneCount,
    nextId: steps.find((step) => !step.isDone)?.id || '',
    isComplete: doneCount === steps.length,
  }
}

export function rememberedSteps() {
  const stored = readStoredJSON(STORAGE_KEY, [])
  return Array.isArray(stored) ? stored.filter((id) => STEP_IDS.includes(id)) : []
}

export const rememberSteps = (steps) => writeStored(STORAGE_KEY, JSON.stringify(steps))
