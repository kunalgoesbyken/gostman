import { ABOUT_TEXT } from '../aboutText'
import { openLink } from '../about'
import { ALL_RELEASES_URL } from '../siteLinks'
import { APP_VERSION } from '../appVersion'
import { releasesBetween } from './releaseNotes'
import { writeSeenVersion } from '../storage/storage'
import { compareVersions, isValidVersion } from './versions'
import { isDesktopShell } from '../shell/windowControls'

export const releaseNotesUrl = (version) => `${ALL_RELEASES_URL}/tag/v${version}`

export function updatedNotice(seen, current = APP_VERSION) {
  if (!isDesktopShell() || !isValidVersion(seen) || !isValidVersion(current)) return null
  if (compareVersions(current, seen) <= 0 || releasesBetween(seen, current).length > 0) return null
  writeSeenVersion(current)
  return { message: ABOUT_TEXT.updated(current), action: { label: ABOUT_TEXT.releaseNotes, run: () => openLink(releaseNotesUrl(current)) } }
}
