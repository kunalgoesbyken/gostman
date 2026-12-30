import { useHydrated } from "../../hooks/useHydrated"
import { Search } from "../landing/icons"
import { DOCS_TEXT } from "../../lib/docsText"
import { shortcutLabel } from "../../lib/shell/platform"
import { HOVER } from "../ui/interactive"

export function DocsSearchButton({ onOpen }) {
  const shortcut = useHydrated() ? shortcutLabel("K") : ""

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+K Meta+K"
      className={`flex h-9 w-full items-center gap-2 rounded-md border border-border bg-background px-3 text-sm text-muted-foreground ${HOVER}`}
    >
      <Search className="h-4 w-4 shrink-0" />
      <span className="truncate">{DOCS_TEXT.search.open}</span>
      {shortcut ? <kbd className="ml-auto max-lg:hidden">{shortcut}</kbd> : null}
    </button>
  )
}
