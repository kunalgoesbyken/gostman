import SENSITIVE_NAMES from '../../../../../redact/sensitive_words.json'
import CREDENTIAL_HEADERS from '../../../../../redact/credential_headers.json'

export const SENSITIVE_WORDS = SENSITIVE_NAMES.contains

export const SENSITIVE_EXACT_NAMES = SENSITIVE_NAMES.exact

export const isSensitiveName = (name) => {
  const lowered = String(name).toLowerCase()
  return SENSITIVE_EXACT_NAMES.includes(lowered.trim()) || SENSITIVE_WORDS.some((word) => lowered.includes(word))
}

export const isCredentialHeader = (name) => CREDENTIAL_HEADERS.includes(String(name).trim().toLowerCase())

export const withoutSensitiveValues = (values) => (
  Object.fromEntries(Object.entries(values).map(([name, value]) => [name, isSensitiveName(name) ? '' : value]))
)
