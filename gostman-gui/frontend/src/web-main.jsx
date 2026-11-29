import React, { startTransition } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import './index.css'
import WebApp from './WebApp'
import { ErrorBoundary } from './components/shell/ErrorBoundary'
import { isOAuthCallback, relayOAuthCallback } from './lib/backend/oauthPopup'
import { watchSharedLinks } from './lib/data/sharedLink'
import { watchOpenLinks } from './lib/data/openLink'
import { bootLanguage } from './lib/i18n/boot'
import { watchPreferences } from './lib/appearance/preferences'
import { watchInstallPrompt } from './lib/pwa'
import { LANDING_ROUTE, normalize } from './hooks/useRoute'

const isLandingRoute = () => normalize(window.location.pathname) === LANDING_ROUTE

const isPrerenderedLanding = (root) => root.hasChildNodes() && isLandingRoute()

const holdsAppSkeleton = (root) => Boolean(root.firstElementChild?.hasAttribute('data-app-skeleton'))

function mount(root, app) {
  if (isPrerenderedLanding(root)) {
    hydrateRoot(root, app)
    return
  }
  if (!holdsAppSkeleton(root)) {
    root.replaceChildren()
    createRoot(root).render(app)
    return
  }
  const client = createRoot(root)
  startTransition(() => client.render(app))
}

async function renderApp() {
  watchPreferences()
  watchSharedLinks()
  watchOpenLinks()
  const language = bootLanguage()
  if (!isLandingRoute()) await language
  mount(
    document.getElementById('root'),
    <React.StrictMode>
      <ErrorBoundary>
        <WebApp />
      </ErrorBoundary>
    </React.StrictMode>
  )
}

watchInstallPrompt()

if (isOAuthCallback()) relayOAuthCallback()
else renderApp()
