import { isOfferedWith } from './environmentScope'

export const MAX_EXTENDS_DEPTH = 5

const problemKind = (chain, seen, current, parent, folders) => {
  if (!parent) return 'missing'
  if (seen.has(parent.id)) return 'cycle'
  if (chain.length > MAX_EXTENDS_DEPTH) return 'deep'
  return isOfferedWith(current, parent, folders) ? '' : 'scope'
}

export function resolveChain(environments, environment, folders = []) {
  const chain = [environment]
  const seen = new Set([environment.id])
  for (let current = environment; current.extends; current = chain.at(-1)) {
    const parent = environments.find((candidate) => candidate.id === current.extends)
    const kind = problemKind(chain, seen, current, parent, folders)
    if (kind) return { chain: chain.reverse(), problem: { kind, environment, at: current, parent: parent || { id: current.extends } } }
    seen.add(parent.id)
    chain.push(parent)
  }
  return { chain: chain.reverse(), problem: null }
}

export const environmentChain = (environments, environment, folders) => resolveChain(environments, environment, folders).chain

export const isProtectedEnvironment = (environments, environment, folders) => (
  environmentChain(environments, environment, folders).some((link) => link.protected === true)
)

const heightBelow = (environments, environment, seen = new Set([environment.id])) => Math.max(
  0,
  ...environments
    .filter((candidate) => candidate.extends === environment.id && !seen.has(candidate.id))
    .map((candidate) => 1 + heightBelow(environments, candidate, new Set(seen).add(candidate.id)))
)

export function extendCandidates(environments, environment, folders = []) {
  const below = heightBelow(environments, environment)
  return environments.filter((candidate) => {
    if (candidate.id === environment.id || !isOfferedWith(environment, candidate, folders)) return false
    const above = environmentChain(environments, candidate, folders)
    return !above.some((link) => link.id === environment.id) && below + above.length <= MAX_EXTENDS_DEPTH
  })
}
