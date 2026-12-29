import { Suspense } from 'react'
import { BarChart3 } from "lucide-react"
import { EmptyState } from "../../ui/emptyState"
import { TabCount } from "../../ui/tabs"
import { SkeletonLines } from "../../ui/skeleton"
import { countPassed } from "../TestResults"
import { TAB_BODY, TAB_CALLS } from "../../../lib/response/responseTabs"
import { RESPONSE_TEXT } from "../../../lib/response/responseText"
import { historyIdentityOf } from "../../../lib/tree/historyIdentity"
import { lazyNamed } from '../../../lib/shell/lazyNamed'

export const TAB_HEADERS = 'headers'
export const TAB_COOKIES = 'cookies'
export const TAB_TESTS = 'tests'
export const TAB_CONSOLE = 'console'
export const TAB_VISUALIZE = 'visualize'
export const TAB_TIMELINE = 'timeline'
export const TAB_REQUEST = 'request'

const CALLS_BADGE_MAX = 99

const CallsExplorer = lazyNamed(() => import("../CallsExplorer"), 'CallsExplorer')

const testTone = (tests) => (tests.error || countPassed(tests.results) < tests.results.length ? 'destructive' : 'success')

const tabItem = (value, badge = null, marked = false) => ({
  value,
  label: RESPONSE_TEXT.tabs[value],
  marked,
  detail: badge,
  content: <>{RESPONSE_TEXT.tabs[value]}{badge}</>,
})

const callsBadge = (count) => (count === 0 ? null : <>{' '}<TabCount>{count > CALLS_BADGE_MAX ? RESPONSE_TEXT.cappedCount(CALLS_BADGE_MAX) : count}</TabCount></>)

export function CallsTab({ calls, entry, loading, onExport, onShowResponse }) {
  if (calls.length === 0 && loading) return <SkeletonLines label={RESPONSE_TEXT.sending} lines={6} />
  if (calls.length === 0) return <EmptyState icon={BarChart3} title={RESPONSE_TEXT.noCallsTitle} description={RESPONSE_TEXT.noCallsDescription} />
  return (
    <Suspense fallback={null}>
      <CallsExplorer key={historyIdentityOf(entry)} calls={calls} entry={entry} onExport={onExport} onShowResponse={onShowResponse} />
    </Suspense>
  )
}

export function responseTabs({ hasResult, hasTimeline, hasRequest, showsTests, headers, cookies, calls, tests }) {
  return [
    tabItem(TAB_BODY),
    hasResult && tabItem(TAB_HEADERS, <TabCount>{headers.length}</TabCount>, headers.length > 0),
    hasResult && tabItem(TAB_COOKIES, <TabCount>{cookies.length}</TabCount>, cookies.length > 0),
    hasRequest && tabItem(TAB_REQUEST),
    hasTimeline && tabItem(TAB_TIMELINE),
    showsTests && tabItem(TAB_TESTS, <TabCount tone={testTone(tests)}>{countPassed(tests.results)}/{tests.results.length}</TabCount>, true),
    tabItem(TAB_CONSOLE),
    tests?.visualization && tabItem(TAB_VISUALIZE),
    tabItem(TAB_CALLS, callsBadge(calls.length), calls.length > 0),
  ].filter(Boolean)
}
