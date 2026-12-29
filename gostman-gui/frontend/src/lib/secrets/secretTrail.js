import { isFirmName, looksLikeCredential } from './exportBlanking'
import { CREDENTIAL_DESCRIPTORS, isSensitiveName } from './sensitiveNames'

const AMBIGUOUS_MEMBER = 'key'

const isAmbiguousName = (name) => name.toLowerCase() === AMBIGUOUS_MEMBER

export const isSecretName = (name) => isSensitiveName(name) && !isAmbiguousName(name)

const isSecretMember = (name, value, hinted) => isSensitiveName(name) && (hinted || !isAmbiguousName(name) || looksLikeCredential(value))

const isFirmContainer = (name) => isFirmName(name) && !isAmbiguousName(name)

const isDescriptor = (name) => CREDENTIAL_DESCRIPTORS.includes(name.toLowerCase())

export const ROOT_TRAIL = { hinted: false, owner: '' }

export const intoMember = (trail, name) => ({
  hinted: trail.hinted || isSecretName(name),
  owner: isFirmContainer(name) ? name : trail.owner,
})

export function memberLabel(trail, name, value, near) {
  if (isSecretMember(name, value, trail.hinted || near)) return name
  return trail.owner !== '' && !isDescriptor(name) ? trail.owner : null
}
