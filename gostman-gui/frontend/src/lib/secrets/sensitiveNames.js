import SENSITIVE_NAMES from '../../../../../redact/sensitive_words.json'
import CREDENTIAL_HEADERS from '../../../../../redact/credential_headers.json'

export const SENSITIVE_WORDS = SENSITIVE_NAMES.contains

export const SENSITIVE_EXACT_NAMES = SENSITIVE_NAMES.exact

export const SENSITIVE_WHOLE_WORDS = SENSITIVE_NAMES.words

export const AMBIGUOUS_WORDS = SENSITIVE_NAMES.ambiguous

export const PLAIN_NAMES = SENSITIVE_NAMES.plain

export const CREDENTIAL_NOUNS = SENSITIVE_NAMES.credentialNouns

export const CREDENTIAL_SCHEMES = SENSITIVE_NAMES.schemes

export const CREDENTIAL_DESCRIPTORS = SENSITIVE_NAMES.descriptors

export const isCredentialScheme = (word) => CREDENTIAL_SCHEMES.includes(word.toLowerCase())

const WORD_PATTERN = /\p{Lu}+(?!\p{Ll})|\p{Lu}?\p{Ll}+|\p{Nd}+|\p{L}+/gu

export const nameWords = (name) => (String(name).match(WORD_PATTERN) ?? []).map((word) => word.toLowerCase())

export const isSensitiveName = (name) => {
  const lowered = String(name).toLowerCase()
  return SENSITIVE_EXACT_NAMES.includes(lowered.trim())
    || SENSITIVE_WORDS.some((word) => lowered.includes(word))
    || nameWords(name).some((word) => SENSITIVE_WHOLE_WORDS.includes(word))
}

export const isCredentialHeader = (name) => CREDENTIAL_HEADERS.includes(String(name).trim().toLowerCase())

export const isPlainName = (name) => PLAIN_NAMES.includes(String(name).trim().toLowerCase())

export const isSecretHeader = (name) => isCredentialHeader(name) || (isSensitiveName(name) && !isPlainName(name))

