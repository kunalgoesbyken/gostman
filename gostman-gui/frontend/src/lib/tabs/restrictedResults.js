import { EXECUTION_TEXT } from '../run/executionText'
import { isRestrictedResponse } from '../response/response'

const isRestrictedEntry = (entry) => isRestrictedResponse(entry.response)

const isRestrictedFailure = (value) => value?.error === EXECUTION_TEXT.restricted

const staleIn = (tab) => isRestrictedResponse(tab.response) || tab.responses?.some(isRestrictedEntry) || isRestrictedFailure(tab.tokenRequest) || isRestrictedFailure(tab.mcpCatalog)

function withoutRestrictedResults(tab) {
  if (!staleIn(tab)) return tab
  const responses = (tab.responses ?? []).filter((entry) => !isRestrictedEntry(entry))
  return {
    ...tab,
    response: isRestrictedResponse(tab.response) ? responses[0]?.response ?? null : tab.response,
    responses,
    tokenRequest: isRestrictedFailure(tab.tokenRequest) ? null : tab.tokenRequest,
    mcpCatalog: isRestrictedFailure(tab.mcpCatalog) ? null : tab.mcpCatalog,
  }
}

export const withoutRestrictedTabResults = (tabs) => tabs.map(withoutRestrictedResults)
