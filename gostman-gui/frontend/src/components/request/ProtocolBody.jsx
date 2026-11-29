import { useMemo } from "react"
import { McpMedia } from "../mcp/McpMedia"
import { McpNotifications } from "../mcp/McpNotifications"
import { SoapBody } from "./SoapBody"
import { SseView } from "../realtime/SseView"
import { LARGE_BODY_CHARS } from "../../lib/response/largeText"
import { mcpMedia } from "../../lib/mcp/mcpMedia"
import { readSoapResponse } from "../../lib/request/soap"
import { selectSession, useSseStore } from "../../lib/realtime/sseSessions"
import { useAppStore } from "../../store/appStore"

const XML_TYPES = ["text/xml", "application/xml", "application/soap+xml"]

const selectPendingId = (state) => state.tabs.find((tab) => tab.id === state.activeTabId)?.pendingId

function useStreamId(isLoading, response) {
  const pendingId = useAppStore(selectPendingId)
  const streamId = isLoading ? pendingId : response?.streamId
  const hasSession = useSseStore((state) => Boolean(streamId) && Boolean(selectSession(streamId)(state)))
  return hasSession ? streamId : null
}

function useSoap(response) {
  const isXml = Boolean(response) && !response.error && XML_TYPES.includes(response.contentType) && response.body.length <= LARGE_BODY_CHARS
  return useMemo(() => (isXml ? readSoapResponse(response.body) : null), [isXml, response])
}

function useMedia(response) {
  return useMemo(() => mcpMedia(response), [response])
}

export function ProtocolBody({ response, isLoading, isBodyShown, children }) {
  const streamId = useStreamId(isLoading, response)
  const soap = useSoap(isLoading ? null : response)
  const media = useMedia(isLoading ? null : response)
  if (streamId && (isLoading || isBodyShown)) return <SseView streamId={streamId} />
  if (soap && isBodyShown) return <SoapBody soap={soap} />
  const notifications = response?.notifications ?? []
  if (isBodyShown && !isLoading && (notifications.length > 0 || media.length > 0)) {
    return (
      <>
        {notifications.length > 0 && <McpNotifications notifications={notifications} />}
        {media.length > 0 && <McpMedia media={media} />}
        {children}
      </>
    )
  }
  return children
}
