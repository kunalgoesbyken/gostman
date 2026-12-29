import { useMemo } from 'react'
import { responseTabs } from './responseTabItems'
import { useStateFor } from '../../../hooks/useStateFor'
import { TAB_BODY } from '../../../lib/response/responseTabs'
import { sentViewOf } from '../../../lib/response/sentView'

export function useResponseTabs({ tabId, shown, past, latestEntry, tests, calls, hasResult, showsTests, isOpen }) {
  const [chosenTab, setActiveTab] = useStateFor([tabId], TAB_BODY)
  const headers = shown?.headers || []
  const cookies = shown?.cookies || []
  const hasTimeline = Boolean(shown?.timeline)
  const authored = (past ?? latestEntry)?.request
  const sentView = useMemo(() => (shown ? sentViewOf(shown, authored) : null), [shown, authored])
  const hasRequest = sentView !== null
  const items = responseTabs({ hasResult, hasTimeline, hasRequest, showsTests, headers, cookies, calls, tests })
  const activeTab = items.some((item) => item.value === chosenTab) ? chosenTab : TAB_BODY
  const showsBody = isOpen && activeTab === TAB_BODY
  const showsTabs = isOpen && (hasResult || hasTimeline || hasRequest || calls.length > 0)
  return { items, activeTab, setActiveTab, showsBody, showsTabs, headers, cookies, hasTimeline, hasRequest, sentView }
}
