import { useAppStore } from "../store/appStore"
import { Button, buttonVariants } from "./ui/button"
import { openExternal } from "../lib/about"
import { DESKTOP_DOWNLOADS_URL } from "../lib/cliInstall"
import { isDesktopApp } from "../lib/platform"
import { RELAY_LOCAL, useRelayStore } from "../lib/relay"
import { openRelaySettings, switchToHostedRelay } from "../lib/relaySettings"
import { SETTINGS_PANEL } from "../lib/requestSections"
import { RESPONSE_TEXT as TEXT } from "../lib/responseText"
import { cn } from "../lib/utils"

export function DesktopAppLink({ inline = false }) {
  return (
    <a
      href={DESKTOP_DOWNLOADS_URL}
      target="_blank"
      rel="noreferrer"
      onClick={(event) => openExternal(event, DESKTOP_DOWNLOADS_URL)}
      className={inline ? "text-primary hover:underline" : cn(buttonVariants({ size: "sm", variant: "outline" }), "text-foreground")}
    >
      {TEXT.getDesktopApp}
    </a>
  )
}

export function BlockedActions() {
  return (
    <>
      {!isDesktopApp() && <Button size="sm" onClick={openRelaySettings}>{TEXT.useLocalRelay}</Button>}
      <DesktopAppLink />
    </>
  )
}

export function SettingsAction() {
  const showSettings = useAppStore((state) => state.setRequestPanel)
  return <Button size="sm" variant="outline" onClick={() => showSettings(SETTINGS_PANEL)}>{TEXT.openSettings}</Button>
}

export function RelayActions({ onRetry }) {
  const isLocal = useRelayStore((state) => state.mode) === RELAY_LOCAL
  return (
    <>
      {onRetry && <Button size="sm" onClick={onRetry}>{TEXT.retry}</Button>}
      {isLocal ? (
        <>
          <Button size="sm" variant="outline" onClick={openRelaySettings}>{TEXT.openRelaySettings}</Button>
          <Button size="sm" variant="outline" onClick={switchToHostedRelay}>{TEXT.switchToHostedRelay}</Button>
        </>
      ) : (
        <BlockedActions />
      )}
    </>
  )
}
