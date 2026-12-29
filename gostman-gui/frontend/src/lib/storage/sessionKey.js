import { useAppStore } from '../../store/appStore'
import { workspacePathOf } from './workspacePath'

const SEPARATOR = '\n'

const prefixOf = () => `${workspacePathOf(useAppStore.getState())}${SEPARATOR}`

export const sessionKeyOf = (tabId) => `${prefixOf()}${tabId}`

export const tabIdOf = (key) => key.slice(key.lastIndexOf(SEPARATOR) + 1)

export const isInWorkspace = (key) => key.startsWith(prefixOf())

export const statusesByTab = (sessions) => Object.fromEntries(
  Object.entries(sessions).filter(([key]) => isInWorkspace(key)).map(([key, session]) => [tabIdOf(key), session.status]),
)
