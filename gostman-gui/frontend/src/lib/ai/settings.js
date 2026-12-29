import { isPlainObject } from '../dataUtils'
import { readStoredJSON, removeStored, writeStored } from '../storage/storage'
import { PROVIDER_ANTHROPIC, hostOf } from './providers'

const STORAGE_KEY = 'gostman-ai'

export const DEFAULT_AI_SETTINGS = {
  enabled: false,
  consented: false,
  consentedHost: '',
  provider: PROVIDER_ANTHROPIC,
  baseUrl: '',
  model: '',
  allowInsecure: false,
  inlineCompletion: false,
  skipPreview: {},
}

export function loadAiSettings() {
  const stored = readStoredJSON(STORAGE_KEY, null)
  if (!isPlainObject(stored)) return DEFAULT_AI_SETTINGS
  const settings = { ...DEFAULT_AI_SETTINGS, ...stored, skipPreview: { ...stored.skipPreview } }
  return typeof stored.consentedHost === 'string' ? settings : { ...settings, consentedHost: hostOf(settings) }
}

export const saveAiSettings = (settings) => writeStored(STORAGE_KEY, JSON.stringify(settings))

export const forgetAiSettings = () => removeStored(STORAGE_KEY)

export const providerConfig = ({ provider, baseUrl, model, allowInsecure }) => ({ provider, baseUrl, model, allowInsecure })

export const hasConsent = (settings) => settings.consented && settings.consentedHost === hostOf(settings)

export const isAiEnabled = (settings) => settings.enabled && hasConsent(settings)

export const skipsPreview = (settings, taskId) => hasConsent(settings) && settings.skipPreview[taskId] === true

export function withConsent(settings, previous) {
  const consentedHost = settings.consented ? hostOf(settings) : settings.consentedHost
  return { ...settings, consentedHost, skipPreview: consentedHost === previous.consentedHost ? settings.skipPreview : {} }
}

export const isConfigured = (settings) => isAiEnabled(settings) && settings.model.trim() !== ''

export const isInlineCompletionOn = (settings) => isConfigured(settings) && settings.inlineCompletion
