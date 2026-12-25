import { memo, useCallback, useMemo, useState } from 'react'
import { BodyBars } from "./BodyBars"
import { HistoryMenu } from "./HistoryChoices"
import { PanelDialogs } from "./PanelDialogs"
import { PanelResizeHandle } from "./PanelResizeHandle"
import { PanelToolbar } from "./PanelToolbar"
import { BodyToolbar } from "./BodyToolbar"
import { ResponseActions } from "./ResponseActions"
import { PanelContent } from "./PanelContent"
import { ResponseNotices } from "./ResponseNotices"
import { ViewActions } from "./ViewActions"
import { useResponseTabs } from "./useResponseTabs"
import { hasTestOutput } from "../TestResults"
import { Tabs } from "../../ui/tabs"
import { useBodyFilter } from "../../../hooks/response/useBodyFilter"
import { useBodySearch } from "../../../hooks/response/useBodySearch"
import { useBodyTree } from "../../../hooks/response/useBodyTree"
import { useBodyView } from "../../../hooks/response/useBodyView"
import { useEarlierResponses } from "../../../hooks/response/useEarlierResponses"
import { usePanelResize, isInline } from "../../../hooks/response/usePanelResize"
import { usePastInEditor } from "../../../hooks/response/usePastInEditor"
import { useResponseHistory } from "../../../hooks/response/useResponseHistory"
import { useResponseJump } from "../../../hooks/response/useResponseJump"
import { MIN_RESPONSE_HEIGHT_PX } from "../../../lib/shell/layout"
import { copyTextOf } from "../../../lib/response/bodyViews"
import { callsOf } from "../../../lib/response/callHistory"
import { TAB_BODY } from "../../../lib/response/responseTabs"
import { RESPONSE_TEXT } from "../../../lib/response/responseText"
import { cn } from "../../../lib/utils"
import { selectTabHistoryEntry, useAppStore } from "../../../store/appStore"

const NO_HISTORY = []

function panelStyleFor(isFullscreen, isCollapsed, panelShare, docked) {
  if (isFullscreen) return { position: 'fixed', inset: 0, zIndex: 40 }
  if (docked) return { flex: '1 1 auto', minHeight: 0 }
  if (isCollapsed) return { flex: '0 0 auto' }
  return { flex: `0 1 ${panelShare}%`, minHeight: MIN_RESPONSE_HEIGHT_PX }
}

export const ResponsePanel = memo(function ResponsePanel({ tabId, response, history = NO_HISTORY, tests, loading, receiving = null, docked = false, jsonDepth = '', method = '', onJsonDepthChange, onDownload, onSaveSent, onExportHar, onExportCalls, onReadKept, onForgetKept, onRemoveHistory, onOpenSent, onShowPast, onLeavePast, preferredResponse = null, onSaveExample, onExplain, onTrust, onRetry, onCancel }) {
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [isAddingChecks, setIsAddingChecks] = useState(false)
  const historyEntry = useAppStore((state) => selectTabHistoryEntry(state, tabId))
  const calls = useMemo(() => callsOf(historyEntry), [historyEntry])
  const { containerRef, ...resize } = usePanelResize(docked)
  const isBeside = isInline(resize.axis)

  const earlier = useEarlierResponses({ tabId, history, calls, response, loading, receiving, preferredKey: preferredResponse, onReadKept })
  const { past, shown, arriving, choose, choices } = earlier
  const isPastInEditor = usePastInEditor({ tabId, isChosen: earlier.isChosen, past, onShowPast, onLeavePast })
  const body = useBodyView(response, shown)

  const isOpen = isFullscreen || !isCollapsed
  const showsTests = hasTestOutput(tests)
  const tabs = useResponseTabs({ tabId, shown, past, latestEntry: earlier.latestEntry, tests, calls, hasResult: body.hasResult, showsTests, isOpen })
  const { showsBody } = tabs

  const filter = useBodyFilter({ response, shown, tabId, method, jsonDepth, body, showsBody })
  const search = useBodySearch({ response, showsBody, body, filtered: filter.filtered, containerRef })
  const tree = useBodyTree({ body, filter, highlight: search.highlight, onRememberDepth: !past && !docked ? onJsonDepthChange : null })
  const compareHistory = useResponseHistory({ earlier, response, history, historyEntry, onExportHar, onForgetKept, onRemoveHistory })

  const revealJump = ({ tab, query, compare: isCompare }) => {
    if (isCompare) {
      compareHistory.startCompare()
      return
    }
    tabs.setActiveTab(tab)
    if (tab !== TAB_BODY) return
    search.open()
    search.setQuery(query)
  }
  useResponseJump(tabId, revealJump)

  const showCallResponse = (call) => {
    choose(call.responseId)
    tabs.setActiveTab(TAB_BODY)
  }

  const bodyProps = { kind: body.kind, view: body.view, json: body.json, xml: body.xml, formatted: body.formatted.text, filtered: filter.filtered, highlight: search.highlight, binary: body.binary, epoch: tree.epoch, table: body.table, onChooseView: body.chooseView }
  const pastActions = { inEditor: isPastInEditor, compare: compareHistory.compare, onBack: compareHistory.onBack, onOpenSent }
  const handlers = { onDownload, onReadKept, onShowCall: showCallResponse, onExportCalls, onSaveSent, onExplain, onTrust, onRetry, onCancel }

  const toggleFullscreen = useCallback(() => setIsFullscreen((current) => !current), [])
  const toggleCollapse = useCallback(() => setIsCollapsed((current) => !current), [])

  return (
    <>
      {isOpen && !isFullscreen && !docked && <PanelResizeHandle resize={resize} isBeside={isBeside} />}

      <section
        ref={containerRef}
        aria-label={RESPONSE_TEXT.panel}
        data-pane="response"
        data-collapsed={isCollapsed && !isFullscreen ? '' : undefined}
        tabIndex={-1}
        onKeyDown={search.handleKeyDown}
        className={cn('flex min-h-0 flex-col bg-background outline-none', (isFullscreen || (isCollapsed && !isBeside)) && 'border-t border-border')}
        style={panelStyleFor(isFullscreen, isCollapsed, resize.panelShare, docked)}
      >
        <Tabs value={tabs.activeTab} onValueChange={tabs.setActiveTab} className="flex min-h-0 flex-1 flex-col">
          <PanelToolbar
            layout={{ isOpen, isFullscreen, isCollapsed, docked, isBeside, onToggleCollapse: toggleCollapse }}
            tabs={tabs}
            status={{ shown, loading, past, tests, showsTests }}
          >
            <ViewActions
              historyCount={choices.length}
              isHistoryOpen={Boolean(compareHistory.menu)}
              onOpenHistory={compareHistory.toggleMenu}
              search={search}
              filter={filter}
              copyText={showsBody ? copyTextOf(body, filter.filtered) : ''}
            />
            <ResponseActions
              shown={shown}
              hasBody={body.hasBody}
              isLive={!past && !arriving}
              docked={docked}
              isFullscreen={isFullscreen}
              onToggleFullscreen={toggleFullscreen}
              onDownload={onDownload}
              onExplain={onExplain}
              onSaveExample={onSaveExample}
              onAddChecks={() => setIsAddingChecks(true)}
            />
          </PanelToolbar>

          {isOpen && <ResponseNotices tabId={tabId} shown={shown} hasResult={body.hasResult} arriving={arriving} past={past} pastActions={pastActions} onCancel={onCancel} onRetry={onRetry} />}

          {showsBody && <BodyToolbar shown={shown} body={body} tree={tree} />}

          <BodyBars filter={filter} search={search} />

          {isOpen && (
            <PanelContent
              tabs={tabs}
              tabId={tabId}
              shown={shown}
              past={past}
              isLoading={loading && !arriving}
              calls={calls}
              historyEntry={historyEntry}
              tests={tests}
              showsTests={showsTests}
              bodyProps={bodyProps}
              handlers={handlers}
            />
          )}
        </Tabs>
      </section>
      {compareHistory.menu && (
        <HistoryMenu position={compareHistory.menu} earlier={earlier} hasLatest={Boolean(response)} actions={compareHistory.actions} compare={compareHistory.compare} onClose={compareHistory.closeMenu} />
      )}
      <PanelDialogs shown={shown} comparing={compareHistory.comparing} onCloseCompare={compareHistory.closeCompare} isAddingChecks={isAddingChecks} onCloseChecks={() => setIsAddingChecks(false)} />
    </>
  )
})
