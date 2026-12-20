import { cancelSignIn, clearToken, discoverIssuer, obtainToken } from '../auth/oauth'
import { OAUTH_TEXT } from '../auth/oauthText'
import { EXECUTION_TEXT } from '../run/executionText'
import { failureState } from '../response/responseError'

export function createOAuthActions({ backend, store, activeTab, tabById, activeVariables, activeEnvironmentId }) {
  function setToken(tabId, oauth2) {
    const tab = tabById(tabId)
    if (tab) store().updateTabRequest(tabId, { auth: { ...tab.request.auth, oauth2 } })
  }

  async function getToken() {
    const tab = activeTab()
    const { auth, options } = tab.request
    if (store().isRestricted) {
      store().patchTab(tab.id, { tokenRequest: { isPending: false, error: EXECUTION_TEXT.restricted } })
      return
    }
    store().patchTab(tab.id, { tokenRequest: { isPending: true, error: '' } })
    const onDevice = (device) => store().patchTab(tab.id, { tokenRequest: { isPending: true, error: '', device } })
    try {
      setToken(tab.id, await obtainToken(backend, auth.oauth2, activeVariables(), options, { environmentId: activeEnvironmentId(), onDevice }))
      store().patchTab(tab.id, { tokenRequest: null })
    } catch (error) {
      store().patchTab(tab.id, { tokenRequest: { isPending: false, ...failureState(error) } })
    }
  }

  async function discoverEndpoints() {
    const tab = activeTab()
    const { auth, options } = tab.request
    store().patchTab(tab.id, { tokenRequest: { isPending: true, isDiscovering: true, error: '' } })
    try {
      const oauth2 = await discoverIssuer(backend, auth.oauth2, activeVariables(), options)
      setToken(tab.id, oauth2)
      store().patchTab(tab.id, { tokenRequest: { isPending: false, error: '', notice: OAUTH_TEXT.discovered(oauth2.issuer) } })
    } catch (error) {
      store().patchTab(tab.id, { tokenRequest: { isPending: false, ...failureState(error) } })
    }
  }

  function forgetToken() {
    const tab = activeTab()
    setToken(tab.id, clearToken(tab.request.auth.oauth2))
  }

  return { setToken, getToken, discoverEndpoints, forgetToken, cancelToken: () => cancelSignIn(backend) }
}
