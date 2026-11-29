import { RELAY_HOSTED, RELAY_LOCAL, updateRelay } from './relay'
import { SECTION_PRIVACY, selectPreferencesSection } from '../appearance/preferencesSection'
import { useAppStore } from '../../store/appStore'

export function openRelaySettings() {
  updateRelay({ mode: RELAY_LOCAL })
  selectPreferencesSection(SECTION_PRIVACY)
  useAppStore.getState().openPreferencesDialog()
}

export const switchToHostedRelay = () => updateRelay({ mode: RELAY_HOSTED })
