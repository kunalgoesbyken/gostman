import { flushPendingWrites } from '../../store/appStore'
import { getPreferences, resetPreferences, updatePreferences } from '../appearance/preferences'

async function reloadInLanguage() {
  await flushPendingWrites()
  window.location.reload()
}

export function switchLanguage(preference) {
  updatePreferences({ language: preference })
  return reloadInLanguage()
}

export function resetPreferencesSection(section) {
  const { language } = getPreferences()
  resetPreferences(section)
  return getPreferences().language === language ? Promise.resolve() : reloadInLanguage()
}
