import { Check, History } from "lucide-react"
import { ContextMenu } from "../../ui/ContextMenu"
import { Notice } from "../../ui/panel"
import { RESPONSE_TEXT } from "../../../lib/response/responseText"
import { formatTime, sourceText } from "../../../lib/response/responseHistory"
import { historyCallOf } from "../../../lib/response/keptResponses"
import { durationText, sizeText } from "../../../lib/response/callDisplay"
import { CallStatus } from "../CallStatus"
import { LINK_BUTTON } from "../../ui/interactive"

const HISTORY_TEXT = RESPONSE_TEXT.history

const Unmarked = ({ className }) => <span aria-hidden="true" className={className} />

const markOf = (isShown) => (isShown ? Check : Unmarked)

function ChoiceOutcome({ call }) {
  return (
    <span className="flex items-center gap-1.5 font-mono text-2xs tabular-nums">
      <CallStatus call={call} />
      {call.durationMs !== null && <span>{durationText(call.durationMs)}</span>}
      {call.size !== null && <span>{sizeText(call.size)}</span>}
    </span>
  )
}

const choiceLabel = (entry, call) => [formatTime(entry.at), call.host, call.query, sourceText(entry.source)].filter(Boolean).join(' · ')

export const compareLabel = (compare) => (compare.isLatestShown ? HISTORY_TEXT.comparePrevious : HISTORY_TEXT.compare)

function historyMenuItems({ choices, past, hasLatest, select, exportHar, forget, clearRequest, compare }) {
  const latest = hasLatest ? [{ id: 'latest', label: HISTORY_TEXT.latest, icon: markOf(!past), onSelect: () => select(null) }] : []
  const entries = choices.map((entry) => {
    const call = entry.call || historyCallOf(entry.response, new Date(entry.at).toISOString())
    return {
      id: entry.key,
      label: choiceLabel(entry, call),
      icon: markOf(entry.key === past?.key),
      detail: <ChoiceOutcome call={call} />,
      onSelect: () => select(entry.key),
    }
  })
  const actions = [
    ...(compare ? [{ id: 'compare', label: compareLabel(compare), onSelect: compare.onSelect }] : []),
    ...(forget && past?.call ? [{ id: 'forget', label: HISTORY_TEXT.deleteShown, onSelect: () => forget(past.call.responseId) }] : []),
    ...(clearRequest ? [{ id: 'clear', label: HISTORY_TEXT.clearRequest, onSelect: clearRequest }] : []),
    ...(exportHar ? [{ id: 'har', label: HISTORY_TEXT.exportHar, onSelect: exportHar }] : []),
  ].map((item, index) => (index === 0 ? { ...item, separated: true } : item))
  return [...latest, ...entries, ...actions]
}

export function HistoryMenu({ position, earlier, hasLatest, actions, compare, onClose }) {
  const items = historyMenuItems({ choices: earlier.choices, past: earlier.past, hasLatest, select: earlier.choose, compare, ...actions })
  return <ContextMenu position={position} title={HISTORY_TEXT.menu} items={items} onClose={onClose} />
}

export function PastResponseNotice({ past, inEditor, compare, onBack, onOpenSent }) {
  const source = sourceText(past.source)
  return (
    <Notice icon={History}>
      {source ? HISTORY_TEXT.showingFrom({ time: formatTime(past.at), source }) : HISTORY_TEXT.showing(formatTime(past.at))}{' '}
      {inEditor && `${HISTORY_TEXT.inEditor} `}
      {compare && (
        <>
          <button type="button" className={LINK_BUTTON} onClick={compare.onSelect}>{compareLabel(compare)}</button>
          {' · '}
        </>
      )}
      {onOpenSent && past.request && (
        <>
          <button type="button" className={LINK_BUTTON} onClick={() => onOpenSent(past.request)}>{HISTORY_TEXT.openSent}</button>
          {onBack && ' · '}
        </>
      )}
      {onBack && <button type="button" className={LINK_BUTTON} onClick={onBack}>{HISTORY_TEXT.back}</button>}
    </Notice>
  )
}
