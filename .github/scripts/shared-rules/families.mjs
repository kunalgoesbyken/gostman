import { SCHEME_SECRET_PATHS, SECRET_PATHS, secretPlaceholder } from '../../../gostman-gui/frontend/src/lib/auth/authSecrets.js'
import { scrubText } from '../../../gostman-gui/frontend/src/lib/secrets/redact.js'
import { looksLikeCredential } from '../../../gostman-gui/frontend/src/lib/secrets/credentialLook.js'
import { withoutExportSecrets } from '../../../gostman-gui/frontend/src/lib/secrets/exportRedaction.js'
import { requestFamilies } from './requestFamilies.mjs'

const NOTE_HEADER = 'X-Note'

const text = (value) => value ?? ''

const parsedList = (text) => (typeof text === 'string' && text.trim() !== '' ? JSON.parse(text) : {})

const exportRedaction = ({ collection }) => {
  const { requests = [], folders = [], environments = [], settings = {} } = collection
  const redacted = withoutExportSecrets({
    requests,
    folders,
    environments,
    settings,
    variables: parsedList(collection.variables),
    collectionVariables: { variables: collection.variables, meta: collection.variablesMeta },
  })
  const variables = Object.fromEntries(Object.entries(redacted.collection.variables).filter(([name]) => !redacted.placeholders.includes(name)))
  return {
    requests: redacted.collection.requests.map((request) => ({
      name: text(request.name),
      url: text(request.url),
      headers: text(request.headers),
      queryParams: text(request.queryParams),
      vars: text(request.vars),
      body: text(request.body),
      graphqlQuery: text(request.graphqlQuery),
      graphqlVariables: text(request.graphqlVariables),
      examples: text(request.examples),
      auth: request.auth ?? {},
      oauthParams: text(request.auth?.oauth2?.params),
    })),
    folders: redacted.collection.folders.map((folder) => ({
      name: text(folder.name),
      variables: text(folder.variables),
      collectionVariables: text(folder.collectionVariables),
      headers: text(folder.headers),
      auth: folder.auth ?? {},
    })),
    variables,
    placeholders: redacted.placeholders,
    blanked: redacted.blanked,
    unchecked: redacted.unchecked,
  }
}

export const families = {
  redact: ({ secrets, text }) => scrubText(text, secrets),
  credential: ({ value }) => looksLikeCredential(NOTE_HEADER, value),
  authSecrets: () => ({
    secrets: [...SECRET_PATHS].sort().map((path) => ({ path, placeholder: secretPlaceholder(path) })),
    unlistedSchemeFields: SCHEME_SECRET_PATHS.filter((path) => !SECRET_PATHS.includes(path)),
  }),
  exportRedaction,
  ...requestFamilies,
}
