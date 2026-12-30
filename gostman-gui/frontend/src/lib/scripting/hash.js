import { hmac as keyedHash } from '@noble/hashes/hmac.js'
import { md5, sha1 } from '@noble/hashes/legacy.js'
import { sha256, sha512 } from '@noble/hashes/sha2.js'

const ALGORITHMS = { md5, sha1, sha256, sha512 }

export const HASH_ALGORITHMS = Object.keys(ALGORITHMS)

function algorithmOf(name) {
  const key = String(name).toLowerCase().replace('-', '')
  if (!Object.hasOwn(ALGORITHMS, key)) throw new Error(`Unknown hash algorithm "${name}". Use ${HASH_ALGORITHMS.join(', ')}.`)
  return ALGORITHMS[key]
}

export const digest = (name, bytes) => algorithmOf(name)(bytes)

export const hmac = (name, keyBytes, messageBytes) => keyedHash(algorithmOf(name), keyBytes, messageBytes)
