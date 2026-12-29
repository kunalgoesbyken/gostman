import { isDesktopApp } from '../shell/platform'
import { webUrl } from '../webAddress'
import { createStoredState } from './storage'

const STORAGE_KEY = 'gostman.relay'

export const RELAY_HOSTED = 'hosted'
export const RELAY_LOCAL = 'local'
export const RELAY_MODES = [RELAY_HOSTED, RELAY_LOCAL]

export class RelayError extends Error {
  constructor(message) {
    super(message)
    this.name = 'RelayError'
  }
}

export class RelayUnreachableError extends RelayError {
  constructor(origin, message) {
    super(message)
    this.name = 'RelayUnreachableError'
    this.origin = origin
  }
}

export function relayOrigin(address) {
  const parsed = webUrl(address.trim())
  return parsed?.hostname ? parsed.origin : ''
}

export const useRelayStore = createStoredState(STORAGE_KEY, (source) => ({
  mode: RELAY_MODES.includes(source.mode) ? source.mode : RELAY_HOSTED,
  address: typeof source.address === 'string' ? source.address : '',
}))

export const useUsesHostedRelay = () => useRelayStore((state) => state.mode !== RELAY_LOCAL) && !isDesktopApp()

export const updateRelay = (patch) => useRelayStore.getState().update(patch)

export function currentRelay() {
  const { mode, address } = useRelayStore.getState()
  const isLocal = mode === RELAY_LOCAL
  return { isLocal, origin: isLocal ? relayOrigin(address) : '' }
}
