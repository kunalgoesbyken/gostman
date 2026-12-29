import { Check, Copy, Filter, History, Search } from "lucide-react"
import { Button, IconButton } from "../../ui/button"
import { formatNumber } from "../../../lib/i18n/format"
import { useClipboardCopy } from "../../../hooks/useClipboardCopy"
import { shortcutLabel } from "../../../lib/shell/platform"
import { RESPONSE_TEXT } from "../../../lib/response/responseText"

const HISTORY_TEXT = RESPONSE_TEXT.history

function CopyButton({ text }) {
  const { copied, copy } = useClipboardCopy(text)
  return <IconButton label={copied ? RESPONSE_TEXT.copied : RESPONSE_TEXT.copyBody} icon={copied ? Check : Copy} onClick={copy} />
}

function HistoryButton({ count, isOpen, onOpen }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-label={HISTORY_TEXT.menuCount(count)}
      title={HISTORY_TEXT.menuCount(count)}
      aria-haspopup="menu"
      aria-expanded={isOpen}
      onClick={onOpen}
      className="h-7 gap-1 px-1.5 tabular-nums"
    >
      <History aria-hidden="true" />
      {formatNumber(count)}
    </Button>
  )
}

export function ViewActions({ historyCount, isHistoryOpen, onOpenHistory, search, filter, copyText }) {
  return (
    <>
      {historyCount > 0 && <HistoryButton count={historyCount} isOpen={isHistoryOpen} onOpen={onOpenHistory} />}
      {search.canSearch && (
        <IconButton
          label={search.isOpen ? RESPONSE_TEXT.closeSearch : RESPONSE_TEXT.searchBody(shortcutLabel("F"))}
          icon={Search}
          onClick={search.toggle}
        />
      )}
      {filter.hasFilterBar && (
        <IconButton
          label={filter.isShown ? RESPONSE_TEXT.hideFilter : RESPONSE_TEXT.showFilter}
          icon={Filter}
          aria-pressed={filter.isShown || filter.path !== ''}
          onClick={filter.toggle}
          className="hidden max-sm:inline-flex [@media(max-height:700px)]:inline-flex"
        />
      )}
      {copyText && <CopyButton text={copyText} />}
    </>
  )
}
