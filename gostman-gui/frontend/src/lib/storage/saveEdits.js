import { failedFolderSave, settleSaves } from './saveHealth'
import { REACH_IDLE } from './unsavedEdits'
import { useAppStore } from '../../store/appStore'

export async function saveEdits() {
  const { workspaceStatus, reachState } = useAppStore.getState()
  if (workspaceStatus.unreachable || reachState !== REACH_IDLE) return
  await settleSaves()
  const reason = failedFolderSave()
  if (reason !== undefined) throw new Error(reason)
}
