import { flushPendingWrites } from '../../store/appStore'
import { updatePreferences } from '../appearance/preferences'

export async function switchLanguage(preference) {
  updatePreferences({ language: preference })
  await flushPendingWrites()
  window.location.reload()
}
