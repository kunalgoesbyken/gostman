import { textBody } from '../response/response'
import { tabTitle } from '../tabs/tabDisplay'

export const KIND_REQUEST = 'request'
export const KIND_HISTORY = 'history'
export const KIND_RESPONSE = 'response'

const FILE_BODY_TYPES = ['binary', 'multipart']

const field = (label, text) => ({ label, text: typeof text === 'string' ? text : '' })

const bodyOf = (request) => (FILE_BODY_TYPES.includes(request.bodyType) ? '' : request.body)

const requestFields = (request) => [
  field('name', request.name),
  field('url', request.url),
  field('body', bodyOf(request)),
  field('headers', request.headers),
  field('description', request.description),
  field('tags', Array.isArray(request.tags) ? request.tags.join(' ') : ''),
]

const requestDocument = (kind, request) => ({
  key: `${kind}:${request.id}`,
  kind,
  id: request.id,
  title: request.name || request.url,
  subtitle: request.method,
  fields: requestFields(request),
})

const headerLines = (response) => (response.headers || []).map(({ key, value }) => `${key}: ${value}`).join('\n')

const responseDocument = ({ id, title, response }) => ({
  key: `${KIND_RESPONSE}:${id}`,
  kind: KIND_RESPONSE,
  id,
  title,
  subtitle: response.status,
  fields: [field('responseBody', textBody(response)), field('responseHeaders', headerLines(response))],
})

const hasResponse = (tab) => Boolean(tab.response) && !tab.response.error

const documentsOf = new WeakMap()

const documentFor = (source, build) => {
  if (!documentsOf.has(source)) documentsOf.set(source, build(source))
  return documentsOf.get(source)
}

const responseSources = new WeakMap()

function responseSource(tab) {
  const title = tabTitle(tab, tab.response.url || undefined)
  const cached = responseSources.get(tab.response)
  if (cached?.id === tab.id && cached.title === title) return cached
  const source = { id: tab.id, title, response: tab.response }
  responseSources.set(tab.response, source)
  return source
}

export const selectResponseSources = (state) => state.tabs.filter(hasResponse).map(responseSource)

export function buildDocuments({ requests, history, responses }) {
  return [
    ...requests.map((request) => documentFor(request, (source) => requestDocument(KIND_REQUEST, source))),
    ...history.map((entry) => documentFor(entry, (source) => requestDocument(KIND_HISTORY, source))),
    ...responses.map((source) => documentFor(source, responseDocument)),
  ]
}
