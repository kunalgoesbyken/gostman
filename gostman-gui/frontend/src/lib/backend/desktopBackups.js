import { ListBackups, OpenBackupsFolder, RestoreBackup } from '../../../wailsjs/go/appdata/Backups'
import { CancelUpdate, CommandLine, DownloadUpdate, LatestRelease, RestartToUpdate, SetAutoInstall, UpdateState } from '../../../wailsjs/go/updates/Updates'
import { EventsOn } from '../../../wailsjs/runtime/runtime'

const UPDATE_STATE_EVENT = 'update:state'

export const createDesktopBackups = (gate) => ({
  list: () => ListBackups(),
  restore: (id) => gate.during(() => RestoreBackup(id)),
  openFolder: () => OpenBackupsFolder(),
  remindsExport: false,
})

export const desktopUpdates = {
  latest: () => LatestRelease(),
  state: () => UpdateState(),
  download: (version) => DownloadUpdate(version),
  cancel: () => CancelUpdate(),
  restart: () => RestartToUpdate(),
  setAutoInstall: (enabled) => SetAutoInstall(enabled),
  commandLine: () => CommandLine(),
  onState: (listener) => EventsOn(UPDATE_STATE_EVENT, listener),
}
