import { normalizeRequest } from '../request/request'
import { withoutActiveContent } from '../secrets/activeContent'

export const SENT_FIELDS = ['method', 'url', 'queryParams', 'headers', 'body', 'bodyType', 'graphqlQuery', 'graphqlVariables', 'auth', 'vars']

const fieldsOf = (request) => Object.fromEntries(SENT_FIELDS.map((field) => [field, request[field]]))

const isUntouched = (request, shown) => JSON.stringify(fieldsOf(request)) === JSON.stringify(shown)

export function sentFields({ request, source }) {
  const sent = normalizeRequest(request)
  return fieldsOf(source ? withoutActiveContent(sent) : sent)
}

export function pastRequestOf(tab, shown) {
  return { shown, draft: tab.pastRequest?.draft ?? fieldsOf(tab.request) }
}

export function requestAfterPast(tab) {
  const past = tab.pastRequest
  return past && isUntouched(tab.request, past.shown) ? { ...tab.request, ...past.draft } : tab.request
}
