import { useAppStore } from '../../store/appStore'

export function createProcessEnvActions(backend) {
  const source = backend.processEnv
  if (!source) return null
  return {
    allow: async (names) => useAppStore.getState().setProcessEnv(await source.allow(names)),
    refresh: async () => useAppStore.getState().setProcessEnv(await source.read()),
  }
}
