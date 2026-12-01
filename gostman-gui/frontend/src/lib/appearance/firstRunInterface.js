import { INTERFACE_BASIC } from './interfaceModes'
import { hasChosenInterface, updatePreferences } from './preferences'

const isEmptyProfile = (state) => [state.requests, state.folders, state.flows, state.specs, state.requestHistory].every((list) => list.length === 0)

export function chooseInterfaceForFirstRun(state) {
  if (hasChosenInterface() || state.welcomeDismissed || !isEmptyProfile(state)) return
  updatePreferences({ interfaceMode: INTERFACE_BASIC })
}
