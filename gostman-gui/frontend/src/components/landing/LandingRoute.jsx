import { Suspense } from "react"
import { useHydrated } from "../../hooks/useHydrated"
import { LANDING_ROUTE, normalize } from "../../hooks/useRoute"
import { lazyNamed } from "../../lib/shell/lazyNamed"

const Analytics = lazyNamed(() => import("@vercel/analytics/react"), "Analytics")

function landingVisit(event) {
  const url = new URL(event.url)
  if (normalize(url.pathname) !== LANDING_ROUTE) return null
  url.hash = ""
  return { ...event, url: url.href }
}

function LandingAnalytics() {
  const isHydrated = useHydrated()
  if (!isHydrated) return null
  return (
    <Suspense fallback={null}>
      <Analytics beforeSend={landingVisit} />
    </Suspense>
  )
}

export function LandingRoute({ Page, onGetStarted }) {
  return (
    <>
      <Suspense fallback={null}>
        <Page onGetStarted={onGetStarted} />
      </Suspense>
      <LandingAnalytics />
    </>
  )
}
