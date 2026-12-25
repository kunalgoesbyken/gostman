import { ResponseContent } from "./ResponseContent"
import { ProtocolBody } from "../../request/ProtocolBody"
import { TAB_BODY } from "../../../lib/response/responseTabs"

export function PanelContent({ tabs, tabId, shown, past, isLoading, calls, historyEntry, tests, showsTests, bodyProps, handlers }) {
  const { onDownload, onReadKept, onShowCall, ...rest } = handlers
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden [overflow-wrap:anywhere]">
      <ProtocolBody response={shown} isLoading={isLoading} isBodyShown={tabs.activeTab === TAB_BODY}>
        <ResponseContent
          activeTab={tabs.activeTab}
          tabId={tabId}
          shown={shown}
          past={past}
          loading={isLoading}
          calls={calls}
          historyEntry={historyEntry}
          tests={tests}
          showsTests={showsTests}
          hasRequest={tabs.hasRequest}
          sentView={tabs.sentView}
          hasTimeline={tabs.hasTimeline}
          headers={tabs.headers}
          cookies={tabs.cookies}
          body={{ ...bodyProps, onSave: past ? undefined : onDownload }}
          onShowCall={onReadKept ? onShowCall : null}
          {...rest}
        />
      </ProtocolBody>
    </div>
  )
}
