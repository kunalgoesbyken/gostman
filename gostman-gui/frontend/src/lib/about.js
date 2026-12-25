import { browserPlatform, isDesktopApp } from './shell/platform'
import { ALL_RELEASES_URL, ISSUES_URL, REPOSITORY_URL, SITE_URL } from './siteLinks'

export const ABOUT_LINKS = [
  { id: 'website', url: SITE_URL },
  { id: 'source', url: REPOSITORY_URL },
  { id: 'releases', url: ALL_RELEASES_URL },
  { id: 'issues', url: ISSUES_URL },
]

export function buildDiagnostics({ version, requests, folders, environments, theme }) {
  return JSON.stringify({
    app: 'Gostman',
    version,
    runtime: isDesktopApp() ? 'desktop' : 'web',
    platform: browserPlatform(),
    language: navigator.language,
    theme,
    online: navigator.onLine,
    collections: { requests: requests.length, folders: folders.length, environments: environments.length },
  }, null, 2)
}

export function openLink(url) {
  const open = window.runtime?.BrowserOpenURL
  if (open) open(url)
  else window.open(url, '_blank', 'noopener')
}

export function openExternal(event, url) {
  const open = window.runtime?.BrowserOpenURL
  if (!open) return
  event.preventDefault()
  open(url)
}
