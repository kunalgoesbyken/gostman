import { SCHEME_SECRET_PATHS, SECRET_PATHS, secretPlaceholder } from '../../../gostman-gui/frontend/src/lib/auth/authSecrets.js'
import { scrubText } from '../../../gostman-gui/frontend/src/lib/secrets/redact.js'
import { looksLikeCredential } from '../../../gostman-gui/frontend/src/lib/secrets/credentialLook.js'
import { isSecretHeader } from '../../../gostman-gui/frontend/src/lib/secrets/sensitiveNames.js'
import { requestFamilies } from './requestFamilies.mjs'
import { draftRequests } from '../../../gostman-gui/frontend/src/lib/capture/captureConversion.js'
import { parseRows } from '../../../gostman-gui/frontend/src/lib/request/rows.js'

const NOTE_HEADER = 'X-Note'

const headerPairs = (rows) => rows.map(({ key, value }) => ({ key, value }))

const captureDraft = ({ exchange }) => {
  const { headers, examples } = draftRequests([exchange]).requests[0]
  return {
    headers: headerPairs(parseRows(headers)),
    exampleHeaders: headerPairs(examples === '' ? [] : JSON.parse(examples)[0].headers),
  }
}

export const families = {
  redact: ({ secrets, text }) => scrubText(text, secrets),
  credential: ({ value }) => looksLikeCredential(NOTE_HEADER, value),
  secretHeader: ({ header }) => isSecretHeader(header),
  authSecrets: () => ({
    secrets: [...SECRET_PATHS].sort().map((path) => ({ path, placeholder: secretPlaceholder(path) })),
    unlistedSchemeFields: SCHEME_SECRET_PATHS.filter((path) => !SECRET_PATHS.includes(path)),
  }),
  ...requestFamilies,
  captureDraft,
}
