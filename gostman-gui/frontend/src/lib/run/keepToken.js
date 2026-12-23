import { hasOtherToken, isSameSignIn, tokenFieldsOf } from '../auth/oauth'
import { AUTH_OAUTH2 } from '../request/request'

const withStoredToken = (state, request) => {
  const stored = request.id && request.auth.type === AUTH_OAUTH2 && state.requests.find(({ id }) => id === request.id)
  return stored && stored.auth.type === AUTH_OAUTH2 && isSameSignIn(stored.auth.oauth2, request.auth.oauth2) ? { ...request, auth: { ...request.auth, oauth2: { ...request.auth.oauth2, ...tokenFieldsOf(stored.auth.oauth2) } } } : request
}

export const keepingToken = (execute, state) => async (request, ...rest) => {
  const sent = withStoredToken(state(), request)
  const outcome = await execute(sent, ...rest)
  if (request.id && outcome.auth?.type === AUTH_OAUTH2 && hasOtherToken(outcome.auth.oauth2, sent.auth.oauth2)) {
    state().renewRequestToken(request.id, sent.auth.oauth2, tokenFieldsOf(outcome.auth.oauth2))
  }
  return outcome
}
