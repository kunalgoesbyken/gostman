import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react"
import { StatusSummary } from "./ResponseStatus"
import { countPassed } from "../TestResults"
import { IconButton } from "../../ui/button"
import { SectionLabel, Toolbar } from "../../ui/panel"
import { OverflowTabsList } from "../../ui/tabs"
import { RESPONSE_TEXT } from "../../../lib/response/responseText"
import { cn } from "../../../lib/utils"

export const TOOLBAR_ROW = 'h-[calc(2.5rem-1px)]'

function collapseIcon(isBeside, isCollapsed) {
  if (isBeside) return isCollapsed ? ChevronLeft : ChevronRight
  return isCollapsed ? ChevronUp : ChevronDown
}

function PanelTitle({ layout, tabs }) {
  const { isFullscreen, isCollapsed, docked, isBeside, onToggleCollapse } = layout
  return (
    <div className={cn(TOOLBAR_ROW, "flex min-w-40 flex-1 items-center gap-2")}>
      {!isFullscreen && !docked && (
        <IconButton
          label={isCollapsed ? RESPONSE_TEXT.expand : RESPONSE_TEXT.collapse}
          icon={collapseIcon(isBeside, isCollapsed)}
          mirrored={isBeside}
          onClick={onToggleCollapse}
        />
      )}
      {tabs.showsTabs ? (
        <OverflowTabsList
          label={RESPONSE_TEXT.sections}
          items={tabs.items}
          moreLabel={RESPONSE_TEXT.more}
          moreHint={RESPONSE_TEXT.moreHint}
          className="ps-1.5"
        />
      ) : (
        <SectionLabel className="ps-1.5">{RESPONSE_TEXT.panel}</SectionLabel>
      )}
    </div>
  )
}

function PanelStatus({ shown, loading, past, tests, showsTests }) {
  return (
    <div role="status" className={cn(TOOLBAR_ROW, "flex min-w-0 items-center gap-2")}>
      {loading && <span className="sr-only">{RESPONSE_TEXT.sending}</span>}
      {shown && <StatusSummary response={shown} />}
      {showsTests && !past && tests.results.length > 0 && (
        <span className="sr-only">{RESPONSE_TEXT.checksPassed(countPassed(tests.results), tests.results.length)}</span>
      )}
    </div>
  )
}

export function PanelToolbar({ layout, tabs, status, children }) {
  return (
    <Toolbar className={cn("h-auto min-h-10 flex-wrap gap-y-0 ps-1.5 pe-1.5", !layout.isOpen && "border-b-0")}>
      <PanelTitle layout={layout} tabs={tabs} />
      <div className="ms-auto flex min-w-0 max-w-full items-center gap-2">
        <PanelStatus {...status} />
        <div className={cn(TOOLBAR_ROW, "flex shrink-0 items-center gap-1")}>{children}</div>
      </div>
    </Toolbar>
  )
}
