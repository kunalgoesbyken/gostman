import { CopyTextButton } from "./request/CopyTextButton"
import { useBrowserOs } from "../hooks/useBrowserOs"
import { openExternal } from "../lib/about"
import { CLI_DOWNLOADS_URL, cliInstallCommand } from "../lib/storage/cliInstall"
import { PRIVACY_TEXT as TEXT } from "../lib/privacyText"
import { TEXT_LINK } from "./ui/interactive"

export function CliInstallHint({ lead = TEXT.relayInstallLead }) {
  const command = cliInstallCommand(useBrowserOs())

  return (
    <div className="space-y-1.5 text-2xs text-muted-foreground">
      <p>{lead}</p>
      <div className="flex items-center gap-2">
        <code title={command} className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1 font-mono text-foreground">{command}</code>
        <CopyTextButton text={command} />
      </div>
      <a href={CLI_DOWNLOADS_URL} target="_blank" rel="noreferrer" onClick={(event) => openExternal(event, CLI_DOWNLOADS_URL)} className={TEXT_LINK}>
        {TEXT.relayDownloads}
      </a>
    </div>
  )
}
