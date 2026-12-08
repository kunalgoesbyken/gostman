import { requestCatalog } from './catalog'
import { STEP_FLOW, STEP_REQUEST, normalizeFlow, walkSteps } from './model'
import { resolveFlow, resolveRequest } from './validate'

export function requestsOfFlow(flow, { requests, folders, flows }) {
  const catalog = requestCatalog(requests, folders)
  const byId = new Map(requests.map((request) => [request.id, request]))
  const found = new Map()
  const seen = new Set()
  const visit = (current) => {
    if (seen.has(current)) return
    seen.add(current)
    walkSteps(normalizeFlow(current).steps, (step) => {
      if (step.kind === STEP_REQUEST) {
        const entry = resolveRequest(step, catalog)
        if (entry && byId.has(entry.id)) found.set(entry.id, byId.get(entry.id))
      }
      const called = step.kind === STEP_FLOW ? resolveFlow(step, flows) : null
      if (called) visit(called)
    })
  }
  visit(flow)
  return [...found.values()]
}
