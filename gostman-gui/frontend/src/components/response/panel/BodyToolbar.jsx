import { FileText } from "lucide-react"
import { LargeBodyNotice, TreeControls } from "../ResponseBody"
import { ViewAs } from "./ViewAs"
import { FORMAT_DONE } from "../../../hooks/response/useOffThreadJson"
import { Notice, STACKED_TOOLBAR, Toolbar } from "../../ui/panel"
import { SegmentedControl } from "../../ui/segmented"
import { formatNumber } from "../../../lib/i18n/format"
import { formatBytes } from "../../../lib/byteSize"
import { chooseDepth, collapseTarget, expandAll, hasUnopenedNodes, opensBeyondLevel } from "../../../lib/json/jsonTreeView"
import { RESPONSE_TEXT } from "../../../lib/response/responseText"

function DepthControls({ tree }) {
  const { epoch, baseDepth, defaultDepth, rememberDepth } = tree
  return (
    <TreeControls
      depth={epoch.depth}
      isRemembered={epoch.depth === baseDepth}
      isOpenedBeyond={opensBeyondLevel(epoch, defaultDepth)}
      canExpandMore={hasUnopenedNodes(epoch)}
      collapseTo={collapseTarget(epoch, defaultDepth)}
      onChoose={(next) => chooseDepth(epoch, next)}
      onExpandAll={() => expandAll(epoch)}
      onRemember={rememberDepth}
    />
  )
}

function LinesNotice({ lines }) {
  const hasSkipped = lines.skipped.length > 0
  return (
    <Notice tone={hasSkipped ? 'warning' : 'muted'} icon={FileText}>
      {hasSkipped ? RESPONSE_TEXT.linesSkipped({ count: lines.skipped.length, first: formatNumber(lines.skipped[0]) }) : RESPONSE_TEXT.lines}
    </Notice>
  )
}

export function BodyToolbar({ shown, body, tree }) {
  const { kind, view, views, lines, isLarge, canFormat, canViewAs, formatted, format, unreadKind, chooseView, chooseKind } = body
  return (
    <>
      {isLarge && view !== 'table' && formatted.status !== FORMAT_DONE && (
        <LargeBodyNotice size={formatBytes(shown.size)} canFormat={canFormat} formatted={formatted} onFormat={format} />
      )}

      {views.length > 1 && (
        <Toolbar className={STACKED_TOOLBAR}>
          <SegmentedControl
            label={RESPONSE_TEXT.bodyView}
            options={views.map((option) => ({ value: option, label: RESPONSE_TEXT.views[option] }))}
            value={view}
            onChange={chooseView}
          />
          {canViewAs && <ViewAs value={kind} onChange={chooseKind} />}
          {tree.epoch && tree.nesting >= 1 && <DepthControls tree={tree} />}
        </Toolbar>
      )}

      {lines && <LinesNotice lines={lines} />}

      {unreadKind && (
        <Notice tone="warning" icon={FileText}>{RESPONSE_TEXT.viewAsFailed(RESPONSE_TEXT.viewAsKinds[unreadKind])}</Notice>
      )}
    </>
  )
}
