import { memo, useEffect, useRef, useState } from "react"
import { Code, Gauge, Plug, Save, Send, Unplug, X } from "lucide-react"
import { Badge } from "../ui/badge"
import { Button } from "../ui/button"
import { Input } from "../ui/input"
import { Select } from "../ui/select"
import { SegmentedControl } from "../ui/segmented"
import { VariableInput } from "../variables/VariableInput"
import { methodStyle } from "../../lib/request/methodColors"
import { useFittingText } from "../../hooks/useFittingText"
import { useShortcutLabel } from "../../hooks/useShortcuts"
import { LOAD_TEST_TEXT } from "../../lib/run/loadTestText"
import { shownMethod } from "../../lib/request/methodLabel"
import { nameOnFirstSave } from "../../lib/request/requestName"
import { PLAIN_METHODS, REQUEST_PROTOCOLS, hasMethodChoice, protocolIdOf } from "../../lib/request/requestProtocols"
import { featureById } from "../../lib/features/featureIndex"
import { isMissingHere } from "../../lib/shell/platform"
import { REQUEST_BAR_TEXT as TEXT } from "../../lib/request/requestBarText"
import { hintWithShortcut } from "../../lib/shell/shortcuts"
import { SOCKET_IDLE } from "../../lib/realtime/socketSessions"
import { VIEW_FULL, VIEW_VARIABLES } from "../../lib/request/requestView"
import { VARIABLES_VIEW_TEXT } from "../../lib/variables/variablesPanelText"
import { isCurlPaste } from "../../lib/request/curlPaste"
import { HOVER_FILL } from "../ui/interactive"
import { isImeEvent } from "../../lib/shell/imeEvent"

const asOption = (method) => ({ value: method, label: method })

const isMissingProtocol = (protocol) => isMissingHere(featureById(protocol.feature)?.platforms)

const methodOptions = (current) => (PLAIN_METHODS.includes(current) ? PLAIN_METHODS : [...PLAIN_METHODS, current]).map(asOption)

function useDetectedProtocol(requestId, protocolId) {
  const previous = useRef({ requestId, protocolId })
  const [detected, setDetected] = useState("")
  const pickedRef = useRef(false)
  useEffect(() => {
    const before = previous.current
    previous.current = { requestId, protocolId }
    if (before.requestId !== requestId) setDetected("")
    else if (before.protocolId !== protocolId) setDetected(pickedRef.current ? "" : protocolId)
    pickedRef.current = false
  }, [requestId, protocolId])
  return [detected, () => { pickedRef.current = true }]
}

function SendButton({ size, loading, socketStatus, hint, cancelHint, onSend, onCancel, onDisconnect }) {
  if (loading) {
    return (
      <Button variant="destructive" size={size} onClick={onCancel} title={cancelHint} className="[@container_address_(max-width:45.99rem)]:flex-1">
        <X />
        {TEXT.cancel}
      </Button>
    )
  }
  if (socketStatus !== null && socketStatus !== SOCKET_IDLE) {
    return (
      <Button variant="outline" size={size} onClick={onDisconnect} className="[@container_address_(max-width:45.99rem)]:flex-1">
        <Unplug />
        {TEXT.disconnect}
      </Button>
    )
  }
  const label = socketStatus === null ? TEXT.send : TEXT.connect
  return (
    <Button size={size} onClick={onSend} title={hint(label)} className="[@container_address_(max-width:45.99rem)]:flex-1">
      {socketStatus === null ? <Send className="rtl:-scale-x-100" /> : <Plug />}
      {label}
    </Button>
  )
}

function ActionButton({ icon: Icon, label, hint, ...props }) {
  return (
    <Button aria-label={label} title={hint} {...props}>
      <Icon />
      <span className="hidden xl:inline">{label}</span>
    </Button>
  )
}

function ViewSwitch({ view, onChange }) {
  const options = [
    { value: VIEW_FULL, label: VARIABLES_VIEW_TEXT.fullEditor },
    { value: VIEW_VARIABLES, label: VARIABLES_VIEW_TEXT.variables },
  ]
  return <SegmentedControl label={VARIABLES_VIEW_TEXT.switchLabel} options={options} value={view} onChange={onChange} className="shrink-0 flex-none" />
}

export const RequestBar = memo(function RequestBar({
  activeRequest,
  onMethodChange,
  onProtocolChange,
  onUrlChange,
  onNameChange,
  onSend,
  onCancel,
  onSave,
  onGenerateCode,
  onLoadTest,
  onPasteCurl,
  onDisconnect,
  socketStatus,
  hasOpenSession,
  loading,
  view,
  onViewChange,
}) {
  const isSocket = socketStatus !== null
  const method = shownMethod(activeRequest, isSocket)
  const protocolId = protocolIdOf(activeRequest, isSocket)
  const draftName = nameOnFirstSave(activeRequest)
  const typedName = draftName === activeRequest.name ? activeRequest.name : ""
  const [detected, markPicked] = useDetectedProtocol(activeRequest.id, protocolId)
  const chooseProtocol = (id) => {
    markPicked()
    onProtocolChange(id)
  }
  const urlRef = useRef(null)
  const urlPlaceholder = useFittingText(urlRef, TEXT.methodPlaceholders[method] || TEXT.urlPlaceholders)
  const sendShortcut = useShortcutLabel("sendRequest")
  const cancelShortcut = useShortcutLabel("cancelRequest")
  const saveShortcut = useShortcutLabel("saveRequest")

  const handlePaste = (event) => {
    const pastedText = event.clipboardData.getData("text")
    if (!isCurlPaste(pastedText)) return
    event.preventDefault()
    onPasteCurl(pastedText)
  }

  const handleUrlKeyDown = (event) => {
    if (event.key !== "Enter" || isImeEvent(event)) return
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    event.preventDefault()
    if (!loading) onSend()
  }

  const isVariablesView = view === VIEW_VARIABLES

  const sendButton = (
    <SendButton
      size={isVariablesView ? "sm" : undefined}
      loading={loading}
      socketStatus={socketStatus}
      hint={(label) => hintWithShortcut(label, sendShortcut)}
      cancelHint={hintWithShortcut(TEXT.cancel, cancelShortcut)}
      onSend={onSend}
      onCancel={onCancel}
      onDisconnect={onDisconnect}
    />
  )

  if (isVariablesView) {
    return (
      <div data-pane="address" className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2">
        <h2 title={draftName} className="min-w-0 flex-1 truncate px-2 text-sm font-medium">{draftName || TEXT.untitled}</h2>
        {sendButton}
        <ViewSwitch view={view} onChange={onViewChange} />
      </div>
    )
  }

  return (
    <div data-pane="address" className="flex shrink-0 flex-col gap-2 border-b border-border px-3 py-2">
      <div className="flex items-center gap-2">
        <Input
          placeholder={draftName || TEXT.untitled}
          value={typedName}
          title={draftName}
          onChange={(event) => onNameChange(event.target.value)}
          aria-label={TEXT.name}
          className={`-ms-2 flex-1 border-0 text-sm font-medium ${HOVER_FILL} focus:bg-transparent focus:ring-1 focus:ring-inset focus:ring-border`}
        />
        {detected && <Badge role="status" className="shrink-0">{TEXT.detected(TEXT.protocols[detected])}</Badge>}
        {onViewChange && <ViewSwitch view={view} onChange={onViewChange} />}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex w-full items-center gap-2 [@container_address_(min-width:46rem)]:contents">
          <Select
            value={protocolId}
            onChange={(event) => chooseProtocol(event.target.value)}
            aria-label={TEXT.protocol}
            disabled={hasOpenSession}
            controlSize="md"
            className="w-24 [@container_address_(min-width:46rem)]:w-36"
          >
            {REQUEST_PROTOCOLS.filter((protocol) => protocol.id === protocolId || !isMissingProtocol(protocol)).map((protocol) => (
              <option key={protocol.id} value={protocol.id}>{isMissingProtocol(protocol) ? TEXT.desktopOnly(TEXT.protocols[protocol.id]) : TEXT.protocols[protocol.id]}</option>
            ))}
          </Select>

          {hasMethodChoice(protocolId) && (
            <Select
              value={activeRequest.method}
              onChange={(event) => onMethodChange(event.target.value)}
              aria-label={TEXT.method}
              controlSize="md"
              dir="ltr"
              style={methodStyle(method)}
              className="w-24 font-mono font-semibold [@container_address_(min-width:46rem)]:w-28"
            >
              {methodOptions(activeRequest.method).map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
          )}

          <div className="min-w-0 flex-1 [@container_address_(min-width:46rem)]:min-w-40">
            <VariableInput
              ref={urlRef}
              placeholder={urlPlaceholder}
              value={activeRequest.url}
              onChange={(event) => onUrlChange(event.target.value)}
              onPaste={handlePaste}
              onKeyDown={handleUrlKeyDown}
              aria-label={TEXT.url}
              data-pane-entry
              spellCheck={false}
              controlSize="md"
              className="font-mono"
            />
          </div>
        </div>

        <div className="flex w-full items-center gap-2 [@container_address_(min-width:46rem)]:contents">
          {sendButton}
          <ActionButton icon={Save} label={TEXT.save} hint={hintWithShortcut(TEXT.save, saveShortcut)} variant="secondary" onClick={onSave} />
          <ActionButton icon={Code} label={TEXT.code} hint={TEXT.codeHint} variant="outline" onClick={onGenerateCode} />
          {onLoadTest && <ActionButton icon={Gauge} label={LOAD_TEST_TEXT.barLabel} hint={LOAD_TEST_TEXT.barHint} variant="outline" onClick={onLoadTest} />}
        </div>
      </div>
    </div>
  )
})
