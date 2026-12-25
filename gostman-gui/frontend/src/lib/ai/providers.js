import RULES from '../../../../../ai/providers.json'
import { AI_TEXT } from './aiText'

export const AI_RULES = RULES

export const PROVIDER_ANTHROPIC = 'anthropic'
export const PROVIDER_OPENAI = 'openai'
export const PROVIDER_GEMINI = 'gemini'
const PROVIDER_OPENROUTER = 'openrouter'
export const PROVIDER_OLLAMA = 'ollama'
export const PROVIDER_LM_STUDIO = 'lmstudio'
export const PROVIDER_CUSTOM = 'custom'

const PRESENTATION = {
  [PROVIDER_ANTHROPIC]: { label: 'Anthropic', modelHint: 'claude-sonnet-5-5' },
  [PROVIDER_OPENAI]: { label: 'OpenAI', modelHint: 'gpt-6.1-sol' },
  [PROVIDER_GEMINI]: { label: 'Google Gemini', modelHint: 'gemini-3.8-flash' },
  [PROVIDER_OPENROUTER]: { label: 'OpenRouter', modelHint: 'anthropic/claude-sonnet-5.5' },
  [PROVIDER_OLLAMA]: { get label() { return AI_TEXT.providers.local('Ollama') }, modelHint: 'qwen3' },
  [PROVIDER_LM_STUDIO]: { get label() { return AI_TEXT.providers.local('LM Studio') }, modelHint: 'openai/gpt-oss-20b' },
  [PROVIDER_CUSTOM]: { get label() { return AI_TEXT.providers.custom }, get modelHint() { return AI_TEXT.providers.customModelHint } },
}

export const PROVIDERS = RULES.providers.map((provider) => Object.defineProperties({ ...provider }, Object.getOwnPropertyDescriptors(PRESENTATION[provider.id])))

export const providerById = (id) => PROVIDERS.find((provider) => provider.id === id) || PROVIDERS[0]

export const hostOf = (config) => {
  const base = config.baseUrl || providerById(config.provider).baseUrl
  try {
    return new URL(base).host
  } catch {
    return base
  }
}
