import { LINK_TEXT } from '../tree/treeText'

export const isLink = (request) => Boolean(request?.linkedTo)

const byIdOf = (requests) => new Map(requests.map((request) => [request.id, request]))

function problemOf(link, source) {
  if (link.linkedTo === link.id) return LINK_TEXT.self(link.name)
  if (!source) return LINK_TEXT.missing({ name: link.name, id: link.linkedTo })
  if (isLink(source)) return LINK_TEXT.chained({ name: link.name, source: source.name })
  return ''
}

const throughLink = (source, link) => ({
  ...source,
  id: link.id,
  name: link.name,
  folderId: link.folderId,
  sortOrder: link.sortOrder,
  timestamp: link.timestamp,
  linkedTo: '',
})

export function linkTarget(link, byId) {
  const source = byId.get(link.linkedTo)
  const problem = problemOf(link, source)
  return problem ? { problem } : { request: throughLink(source, link) }
}

export function resolveLinks(requests, library = requests) {
  if (!requests.some(isLink)) return requests
  const byId = byIdOf(library)
  return requests.map((request) => {
    if (!isLink(request)) return request
    const target = linkTarget(request, byId)
    return target.problem ? { ...request, linkProblem: target.problem } : target.request
  })
}

export const usableLinks = (requests, library) => resolveLinks(requests, library).filter((request) => !request.linkProblem)

export const brokenLinks = (requests) => resolveLinks(requests).filter((request) => request.linkProblem)

export function openableRequest(request, requests) {
  if (!isLink(request)) return { request }
  const byId = byIdOf(requests)
  const target = linkTarget(request, byId)
  return target.problem ? target : { request: byId.get(request.linkedTo) }
}

export function linksTo(requests, ids) {
  const wanted = new Set(ids)
  return requests.filter((request) => isLink(request) && wanted.has(request.linkedTo))
}

export function detachLinks(selected, all) {
  if (!selected.some(isLink)) return selected
  const kept = new Set(selected.map((request) => request.id))
  const byId = byIdOf(all)
  return selected.map((request) => {
    if (!isLink(request) || kept.has(request.linkedTo)) return request
    const target = linkTarget(request, byId)
    return target.problem ? request : target.request
  })
}
