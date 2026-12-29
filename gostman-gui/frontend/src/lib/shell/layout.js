import { readStored, writeStored } from "../storage/storage"

export const INLINE_AXIS = "inline"
export const BLOCK_AXIS = "block"

export const MIN_RESPONSE_HEIGHT_PX = 120
export const MIN_REQUEST_HEIGHT_PX = 120
export const COMFORT_RESPONSE_HEIGHT_PX = 288
export const DEFAULT_RESPONSE_SHARE = 55
const COMPACT_RESPONSE_SHARE = 75
const NARROW_VIEWPORT_QUERY = "(max-width: 767px)"
export const COMPACT_VIEWPORT_QUERY = "(max-width: 639px)"
const RESPONSE_SHARE_KEYS = { [BLOCK_AXIS]: "gostman.responseShare", [INLINE_AXIS]: "gostman.responseWidthShare" }
const SIDEBAR_OPEN_KEY = "gostman.sidebarOpen"
const MIN_SHARE = 5
const MAX_SHARE = 95

export const isNarrowViewport = () => typeof window !== "undefined" && window.matchMedia(NARROW_VIEWPORT_QUERY).matches

export const isCompactViewport = () => typeof window !== "undefined" && window.matchMedia(COMPACT_VIEWPORT_QUERY).matches

export const clamp = (value, lowest, highest) => Math.max(lowest, Math.min(highest, value))

export const VIEWPORT_MARGIN = 8

export const insideViewport = (start, size, viewport) => clamp(start, VIEWPORT_MARGIN, viewport - size - VIEWPORT_MARGIN)

function storedNumber(key, lowest, highest, fallback) {
  const value = Number(readStored(key))
  return value >= lowest && value <= highest ? value : fallback
}

export const rememberedResponseShare = (axis) => storedNumber(RESPONSE_SHARE_KEYS[axis], MIN_SHARE, MAX_SHARE, null)

export const rememberResponseShare = (axis, share) => writeStored(RESPONSE_SHARE_KEYS[axis], String(Math.round(share)))

export const forgetResponseShare = (axis) => writeStored(RESPONSE_SHARE_KEYS[axis], "")

export const defaultResponseShare = (axis, available, isCompact) => (
  axis === BLOCK_AXIS && available > 0
    ? Math.min(((available - MIN_REQUEST_HEIGHT_PX) / available) * 100, Math.max((COMFORT_RESPONSE_HEIGHT_PX / available) * 100, isCompact ? COMPACT_RESPONSE_SHARE : DEFAULT_RESPONSE_SHARE))
    : DEFAULT_RESPONSE_SHARE
)

export const rememberedSidebarOpen = () => !isNarrowViewport() && readStored(SIDEBAR_OPEN_KEY) !== "false"

export function rememberSidebarOpen(isOpen) {
  if (!isNarrowViewport()) writeStored(SIDEBAR_OPEN_KEY, String(isOpen))
}

const PANE_WIDTH_VAR = "--pane-width"

const paneSpec = (storageKey, min, fallback, max, minMain, widthVar = PANE_WIDTH_VAR, axis = INLINE_AXIS) => ({ storageKey, min, fallback, max, minMain, widthVar, axis })

export const SIDEBAR_PANE = paneSpec("gostman.sidebarWidth", 224, 312, 480, 480, "--sidebar-width")
export const FLOW_PANE = paneSpec("gostman.flowPaneWidth", 320, 512, 800, 360)
export const SPEC_EDITOR_PANE = paneSpec("gostman.specEditorPreviewWidth", 360, 640, 1100, 360)
export const SPEC_PROBLEMS_PANE = paneSpec("gostman.specProblemsHeight", 72, 176, 640, 160, "--pane-height", BLOCK_AXIS)
export const GRAPHQL_SCHEMA_PANE = paneSpec("gostman.graphqlSchemaWidth", 208, 320, 560, 280)
export const GRAPHQL_BUILDER_PANE = paneSpec("gostman.graphqlBuilderWidth", 256, 448, 720, 280)
export const MCP_SCHEMA_PANE = paneSpec("gostman.mcpSchemaWidth", 208, 448, 720, 280)
export const ENVIRONMENT_PANE = paneSpec("gostman.environmentListWidth", 160, 224, 420, 320)
export const EXAMPLES_PANE = paneSpec("gostman.examplesListWidth", 160, 224, 420, 320)
export const PREFERENCES_PANE = paneSpec("gostman.preferencesListWidth", 144, 176, 320, 360)
export const SPEC_PANE = paneSpec("gostman.specListWidth", 192, 288, 560, 320)
export const GIT_CHANGES_PANE = paneSpec("gostman.gitChangesWidth", 224, 320, 640, 320)
export const GIT_HISTORY_PANE = paneSpec("gostman.gitHistoryWidth", 224, 320, 640, 320)

export const rememberedPaneWidth = (pane) => storedNumber(pane.storageKey, pane.min, pane.max, pane.fallback)

export const rememberPaneWidth = (pane, width) => writeStored(pane.storageKey, String(Math.round(width)))

export const widestPaneFor = (pane, containerSize) => clamp(containerSize - pane.minMain, pane.min, pane.max)

export const paneWidthValue = (pane, size) => (pane.axis === BLOCK_AXIS ? `${size}px` : `min(${size}px, 100% - ${pane.minMain}px)`)

export const paneWidthStyle = (pane, width) => ({ [pane.widthVar]: paneWidthValue(pane, width) })

export const sidebarWidthStyle = (width) => paneWidthStyle(SIDEBAR_PANE, width)

export const rememberedSidebarWidth = () => rememberedPaneWidth(SIDEBAR_PANE)
