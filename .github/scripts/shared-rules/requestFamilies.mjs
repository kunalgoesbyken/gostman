import { stripJsonComments } from '../../../gostman-gui/frontend/src/lib/json/jsonc.js'
import { parseVariableMap, substitutePlaceholders } from '../../../gostman-gui/frontend/src/lib/variables/placeholders.js'
import { findReferences } from '../../../gostman-gui/frontend/src/lib/variables/variables.js'
import { isCurlPaste } from '../../../gostman-gui/frontend/src/lib/request/curlPaste.js'
import { curlOptionsOf, generateAllSnippets } from '../../../gostman-gui/frontend/src/lib/codegen/codeGenerator.js'
import { resolveLayers, scopeLayers } from '../../../gostman-gui/frontend/src/lib/variables/variableScopes.js'

const NO_ENVIRONMENT = ''

const expand = ({ variables, text }) => {
  const parsed = parseVariableMap(variables)
  if (parsed === null) throw new Error('the variables are not a JSON object')
  return substitutePlaceholders(text, parsed)
}

const environmentChain = ({ environments, active }) => {
  const state = {
    isRestricted: false,
    globalEnvironments: [],
    activeGlobalEnvironmentId: NO_ENVIRONMENT,
    environments,
    environmentChoices: {},
    activeEnvironmentId: active,
    folders: [],
    dotEnv: {},
    processEnv: {},
    collectionVariables: '{}',
    collectionVariablesMeta: '',
    sessionVariables: {},
  }
  const resolved = resolveLayers(scopeLayers(state, {}))
  return Object.fromEntries(Array.from(resolved, ([name, { value }]) => [name, value]))
}

export const requestFamilies = {
  jsonc: ({ text }) => stripJsonComments(text),
  expand,
  placeholderSpans: ({ text }) => findReferences(text).map(({ start, end }) => text.slice(start, end)),
  curlLead: ({ text }) => isCurlPaste(text),
  curlSnippet: ({ prepared, options }) => generateAllSnippets(prepared, curlOptionsOf({ options })).curl,
  environmentChain,
}
