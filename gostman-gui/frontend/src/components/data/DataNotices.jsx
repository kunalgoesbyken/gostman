import { AlertTriangle, Download } from "lucide-react"
import { DismissibleNotice, UpdateNotice, useUpdateNotice } from "../shell/UpdateNotice"
import { DATA_TEXT } from "../../lib/dataText"
import { dismissExportReminder, useExportReminder } from "../../lib/data/exportReminder"
import { dismissCommandLine, openUpdatesSection, selectCommandLineNotice, useCommandLine, useUpdateCheck, useUpdateProgress, useUpdateStore } from "../../lib/storage/updates"
import { UPDATES_TEXT } from "../../lib/storage/updatesText"
import { useAppStore } from "../../store/appStore"

export function DataNotices({ updates, remindsExport, onExport }) {
  useUpdateCheck(updates)
  const notice = useUpdateNotice()
  const requestCount = useAppStore((s) => s.requests.length)
  const remindsNow = useExportReminder(Boolean(remindsExport), requestCount)
  const commandLine = useCommandLine()
  const method = useUpdateProgress((state) => state.method)
  const commandLineDismissed = useUpdateStore((state) => state.commandLineDismissed)

  if (notice) return <UpdateNotice updates={updates} notice={notice} />
  if (selectCommandLineNotice(commandLine, commandLineDismissed)) {
    return (
      <DismissibleNotice
        icon={AlertTriangle}
        label={UPDATES_TEXT.commandLineNotice}
        hint={UPDATES_TEXT.commandLineOlder(commandLine.version, __APP_VERSION__, method)}
        dismissLabel={UPDATES_TEXT.commandLineNoticeDismiss}
        onOpen={openUpdatesSection}
        onDismiss={dismissCommandLine}
      />
    )
  }
  if (!remindsNow) return null
  return (
    <DismissibleNotice
      icon={Download}
      label={DATA_TEXT.exportReminder}
      hint={DATA_TEXT.exportReminderHint}
      dismissLabel={DATA_TEXT.exportReminderDismiss}
      onOpen={onExport}
      onDismiss={dismissExportReminder}
    />
  )
}
