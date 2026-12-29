import { memo, useRef, useState } from "react"
import { ArrowLeft, ArrowLeftRight, CircleHelp, Compass, Download, Hand, Info, Keyboard, Route, PanelLeft, Search, Newspaper, Settings } from "lucide-react"
import { Button, ICON_ONLY_BELOW_LG, ICON_ONLY_BELOW_XL, IconButton } from "../ui/button"
import { EnvironmentSwitcher } from "../variables/EnvironmentSwitcher"
import { StorageMenu } from "../sidebar/StorageMenu"
import { ToolsMenu } from "../tools/ToolsMenu"
import { ContextMenu } from "../ui/ContextMenu"
import { WindowControls } from "./WindowControls"
import { isDesktopShell, isDragRegion, windowControls } from "../../lib/shell/windowControls"
import { promptInstall, useInstallable } from "../../lib/pwa"
import { INSTALL_TEXT } from "../../lib/storage/installText"
import { cn } from "../../lib/utils"
import { SIDEBAR_TEXT } from "../../lib/tree/sidebarText"
import { APP_TEXT } from "../../lib/appText"
import { COMMAND_TEXT } from "../../lib/shell/commandText"
import { PREFERENCES_TEXT } from "../../lib/appearance/preferencesText"
import { ABOUT_TEXT } from "../../lib/aboutText"
import { FEATURES_TEXT } from "../../lib/features/featuresText"
import { SHORTCUT_TEXT } from "../../lib/shell/shortcutText"
import { WELCOME_TEXT } from "../../lib/features/welcomeText"
import { TRANSFER_TEXT } from "../../lib/data/importText"
import { hintWithShortcut } from "../../lib/shell/shortcuts"
import { useShortcutLabel } from "../../hooks/useShortcuts"
import { useWindowFrame } from "../../hooks/useWindowFrame"
import { useIsBasicInterface } from "../../lib/appearance/preferences"
import { useAppStore } from "../../store/appStore"
import { Logo } from "../ui/logo"
import { TOUR_TEXT } from "../../lib/features/tourText"
import { startTourReplay } from "../../lib/features/tour"

const DRAG = { "--wails-draggable": "drag" }
const NO_DRAG = { "--wails-draggable": "no-drag" }

const toggleMaximiseOnDragRegion = (event) => {
  if (isDragRegion(event.target)) windowControls.toggleMaximise()
}

function HelpMenu({ style }) {
  const [anchor, setAnchor] = useState(null)
  const buttonRef = useRef(null)
  const state = useAppStore.getState
  const items = [
    { id: "explore", label: FEATURES_TEXT.title, icon: Compass, onSelect: () => state().openExplore() },
    { id: "whats-new", label: FEATURES_TEXT.whatsNewTitle, icon: Newspaper, onSelect: () => state().openWhatsNew() },
    { id: "welcome", label: WELCOME_TEXT.commandTitle, icon: Hand, onSelect: () => state().showWelcome() },
    { id: "tour", label: TOUR_TEXT.replay, icon: Route, onSelect: startTourReplay },
    { id: "shortcuts", label: SHORTCUT_TEXT.title, icon: Keyboard, onSelect: () => state().openShortcutsDialog() },
    { id: "about", label: ABOUT_TEXT.commandTitle, icon: Info, onSelect: () => state().openAbout() },
  ]
  const toggle = () => {
    const rect = buttonRef.current.getBoundingClientRect()
    setAnchor(anchor ? null : { x: rect.left, y: rect.bottom })
  }
  return (
    <>
      <IconButton ref={buttonRef} label={FEATURES_TEXT.helpMenu} icon={CircleHelp} size="icon" aria-haspopup="menu" aria-expanded={Boolean(anchor)} onClick={toggle} style={style} />
      {anchor && <ContextMenu position={anchor} title={FEATURES_TEXT.helpMenu} items={items} onClose={() => setAnchor(null)} />}
    </>
  )
}

export const AppHeader = memo(function AppHeader({ storage, windowFrame, onImport, onOpenCommands, onToggleSidebar, onBack, gettingStarted }) {
  const isDesktop = isDesktopShell()
  const drawsTitleBar = Boolean(useWindowFrame(windowFrame)?.frameless)
  const paletteShortcut = useShortcutLabel("commandPalette")
  const sidebarShortcut = useShortcutLabel("toggleSidebar")
  const preferencesShortcut = useShortcutLabel("openPreferences")
  const openPreferences = useAppStore((s) => s.openPreferencesDialog)
  const isSidebarOpen = useAppStore((s) => s.isSidebarOpen)
  const canInstall = useInstallable()
  const isBasic = useIsBasicInterface()

  return (
    <header className="relative flex h-12 shrink-0 select-none items-center gap-3 border-b border-border bg-background px-3 max-sm:gap-1 max-sm:px-2" style={drawsTitleBar ? DRAG : undefined} onDoubleClick={drawsTitleBar ? toggleMaximiseOnDragRegion : undefined}>
      <IconButton label={hintWithShortcut(SIDEBAR_TEXT.toggle, sidebarShortcut)} icon={PanelLeft} mirrored size="icon" aria-expanded={isSidebarOpen} onClick={onToggleSidebar} style={drawsTitleBar ? NO_DRAG : undefined} />
      {onBack && <IconButton label={APP_TEXT.backToLanding} icon={ArrowLeft} mirrored size="icon" onClick={onBack} className="max-sm:hidden" />}

      {onBack || isDesktop ? (
        <div className="flex shrink-0 items-center gap-2">
          <Logo className="h-6 w-6 max-sm:hidden" />
          <h1 className="font-brand text-sm font-semibold max-md:sr-only">Gostman</h1>
        </div>
      ) : (
        <h1 className="sr-only">Gostman</h1>
      )}

      <div style={drawsTitleBar ? NO_DRAG : undefined}>
        <StorageMenu storage={storage} />
      </div>

      <div className="ms-auto flex min-w-0 items-center gap-3 max-sm:gap-1 max-sm:overflow-x-auto max-sm:scrollbar-none" style={drawsTitleBar ? NO_DRAG : undefined}>
        <Button variant="ghost" onClick={onOpenCommands} className="hidden lg:inline-flex">
          <Search />
          {COMMAND_TEXT.heading}
          {paletteShortcut && <kbd>{paletteShortcut}</kbd>}
        </Button>
        <IconButton label={COMMAND_TEXT.heading} icon={Search} size="icon" onClick={onOpenCommands} className="lg:hidden" />
        {!isBasic && <ToolsMenu style={drawsTitleBar ? NO_DRAG : undefined} />}
        {gettingStarted}
        <HelpMenu style={drawsTitleBar ? NO_DRAG : undefined} />
        <IconButton label={hintWithShortcut(PREFERENCES_TEXT.title, preferencesShortcut)} icon={Settings} size="icon" onClick={openPreferences} />
        <EnvironmentSwitcher />
        {canInstall && (
          <Button variant="ghost" onClick={promptInstall} title={INSTALL_TEXT.description} className={ICON_ONLY_BELOW_XL}>
            <Download />
            <span className="max-xl:sr-only">{INSTALL_TEXT.label}</span>
          </Button>
        )}
        <Button variant="outline" onClick={onImport} className={cn("max-sm:hidden", ICON_ONLY_BELOW_LG)}>
          <ArrowLeftRight />
          <span className="max-lg:sr-only">{TRANSFER_TEXT.headerButton}</span>
        </Button>
      </div>
      {drawsTitleBar && <WindowControls />}
    </header>
  )
})
