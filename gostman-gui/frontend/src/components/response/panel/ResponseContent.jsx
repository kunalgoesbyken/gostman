import { Suspense } from 'react'
import { Cookie, FileText, FileX, List } from "lucide-react"
import { ConsolePanel } from "../ConsolePanel"
import { DataTable } from "../../ui/dataTable"
import { EmptyState } from "../../ui/emptyState"
import { FeatureEmpty } from "../../features/FeatureEmpty"
import { SendingState } from "../SendingState"
import { SkeletonLines } from "../../ui/skeleton"
import { TestResults } from "../TestResults"
import { VisualizeTab } from "../VisualizeTab"
import { TAB_CALLS } from "../../../lib/response/responseTabs"
import { RESPONSE_TEXT } from "../../../lib/response/responseText"
import { lazyNamed } from '../../../lib/shell/lazyNamed'
import { TAB_HEADERS, TAB_COOKIES, TAB_TESTS, TAB_CONSOLE, TAB_VISUALIZE, TAB_TIMELINE, TAB_REQUEST, CallsTab } from "./responseTabItems"
import { ResponseBody } from "../ResponseBody"
import { ErrorBody } from "./ResponseStatus"

const SentRequestTab = lazyNamed(() => import("../SentRequestTab"), 'SentRequestTab')
const TimelineTab = lazyNamed(() => import("../TimelineTab"), 'TimelineTab')

const HISTORY_TEXT = RESPONSE_TEXT.history

const NO_VALUE = '—'

const flagText = (isSet) => (isSet ? RESPONSE_TEXT.yes : NO_VALUE)

const COLUMN_TEXT = RESPONSE_TEXT.columns

const headerColumns = () => [
  { header: COLUMN_TEXT.name, key: 'key', width: 'w-1/3', cellClassName: 'text-foreground' },
  { header: COLUMN_TEXT.value, key: 'value' },
]

const cookieColumns = () => [
  { header: COLUMN_TEXT.name, key: 'name', cellClassName: 'text-foreground' },
  { header: COLUMN_TEXT.value, text: (cookie) => cookie.value || NO_VALUE },
  { header: COLUMN_TEXT.domain, text: (cookie) => cookie.domain || NO_VALUE },
  { header: COLUMN_TEXT.path, width: 'w-24', text: (cookie) => cookie.path || '/' },
  { header: COLUMN_TEXT.expires, text: (cookie) => cookie.expires || RESPONSE_TEXT.sessionCookie },
  { header: COLUMN_TEXT.secure, width: 'w-20', text: (cookie) => flagText(cookie.secure) },
  { header: COLUMN_TEXT.httpOnly, width: 'w-24', text: (cookie) => flagText(cookie.httpOnly) },
]

const copyOptions = (rows, { nameOf, valueOf, separator, lineLabel }) => ({
  label: RESPONSE_TEXT.copyRow,
  allLabel: RESPONSE_TEXT.copyAll,
  copiedLabel: RESPONSE_TEXT.copied,
  allText: rows.map((row) => `${nameOf(row)}${separator}${valueOf(row)}`).join('\n'),
  items: (row) => [
    { id: 'name', label: RESPONSE_TEXT.copyName, text: nameOf(row) },
    { id: 'value', label: RESPONSE_TEXT.copyValue, text: valueOf(row) },
    { id: 'line', label: lineLabel, text: `${nameOf(row)}${separator}${valueOf(row)}` },
  ],
})

const headerCopy = (headers) => copyOptions(headers, { nameOf: (header) => header.key, valueOf: (header) => header.value, separator: ': ', lineLabel: RESPONSE_TEXT.copyHeaderLine })

const cookieCopy = (cookies) => copyOptions(cookies, { nameOf: (cookie) => cookie.name, valueOf: (cookie) => cookie.value, separator: '=', lineLabel: RESPONSE_TEXT.copyCookieLine })

export function ResponseContent({ activeTab, tabId, shown, past, loading, calls, historyEntry, tests, showsTests, hasRequest, sentView, hasTimeline, headers, cookies, body, onExportCalls, onShowCall, onSaveSent, onExplain, onTrust, onRetry, onCancel }) {
  if (activeTab === TAB_CALLS) return <CallsTab calls={calls} entry={historyEntry} loading={loading} onExport={onExportCalls} onShowResponse={onShowCall} />
  if (loading) return <SendingState tabId={tabId} onCancel={onCancel} />
  if (past?.pending) return <SkeletonLines label={HISTORY_TEXT.loadingKept} lines={6} />
  if (past?.gone) return <EmptyState icon={FileX} title={HISTORY_TEXT.gone} description={HISTORY_TEXT.goneDescription} />
  if (!shown) return <FeatureEmpty surface="response" icon={FileText} title={RESPONSE_TEXT.noResponseTitle} description={RESPONSE_TEXT.noResponseDescription} />
  if (activeTab === TAB_REQUEST && hasRequest) return <Suspense fallback={null}><SentRequestTab view={sentView} sent={shown.sent} onSaveSent={past ? undefined : onSaveSent} /></Suspense>
  if (activeTab === TAB_TIMELINE && hasTimeline) return <Suspense fallback={null}><TimelineTab timeline={shown.timeline} simulated={shown.simulated} proxy={shown.proxy} /></Suspense>
  if (shown.error) return <ErrorBody response={shown} tabId={tabId} onExplain={onExplain} onTrust={onTrust} onRetry={past ? undefined : onRetry} />
  if (activeTab === TAB_TESTS && showsTests) return <TestResults tests={tests} />
  if (activeTab === TAB_CONSOLE) return <ConsolePanel />
  if (activeTab === TAB_VISUALIZE && tests?.visualization) return <VisualizeTab html={tests.visualization} />
  if (activeTab === TAB_HEADERS) {
    if (headers.length === 0) return <EmptyState icon={List} title={RESPONSE_TEXT.noHeadersTitle} description={RESPONSE_TEXT.noHeadersDescription} />
    return <div dir="ltr"><DataTable columns={headerColumns()} rows={headers} copy={headerCopy(headers)} /></div>
  }
  if (activeTab === TAB_COOKIES) {
    if (cookies.length === 0) return <EmptyState icon={Cookie} title={RESPONSE_TEXT.noCookiesTitle} description={RESPONSE_TEXT.noCookiesDescription} />
    return <div dir="ltr"><DataTable columns={cookieColumns()} rows={cookies} copy={cookieCopy(cookies)} /></div>
  }
  return <ResponseBody response={shown} {...body} />
}
