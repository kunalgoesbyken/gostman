import { AUTH_PANEL } from '../request/requestSections'
import { AUTH_INHERIT, SETTINGS_AUTH_TAB, inheritedAuthLayer } from '../request/inheritance'

export function openAuth(state, tabId) {
  const { request } = state.tabs.find((tab) => tab.id === tabId)
  const source = request.auth.type === AUTH_INHERIT ? inheritedAuthLayer(state, request.folderId) : null
  if (source) state.openFolderSettings(source.id, SETTINGS_AUTH_TAB)
  else state.openEditorPanel(tabId, AUTH_PANEL)
}
