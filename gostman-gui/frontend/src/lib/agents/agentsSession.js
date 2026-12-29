import { create } from 'zustand'
import { addressesAsked, keptReadsNeeded, sessionsOf } from './agentActivity'
import { MODELESS_WINDOWS } from '../shell/dialogWindows'
import { showWindow } from '../shell/windowLayers'
import { messageOf } from '../response/responseError'
import { useAppStore } from '../../store/appStore'

export const VIEW_SESSIONS = 'sessions'
export const VIEW_HOSTS = 'hosts'

const REFRESH_MS = 5000

const INITIAL_STATE = {
  isOpen: false,
  view: VIEW_SESSIONS,
  activity: null,
  reached: new Map(),
  keptUrls: new Map(),
  failure: '',
  hostFailure: '',
}

export const useAgentsStore = create(() => INITIAL_STATE)

const agents = () => useAgentsStore.getState()
const patch = (changes) => useAgentsStore.setState(changes)

const urlOf = (record) => (typeof record?.response?.url === 'string' ? record.response.url : '')

export function createAgentActions(backend, { readKept }) {
  const server = backend.agents
  let timer = 0
  let syncing = null

  async function learnKeptUrls(sessions) {
    const ids = keptReadsNeeded(sessions, agents().keptUrls)
    if (ids.length === 0) return agents().keptUrls
    const urls = new Map(agents().keptUrls)
    const records = await Promise.all(ids.map((id) => readKept(id).catch(() => null)))
    ids.forEach((id, index) => urls.set(id, urlOf(records[index])))
    return urls
  }

  async function sync() {
    const sessions = sessionsOf(useAppStore.getState().requestHistory)
    const keptUrls = await learnKeptUrls(sessions)
    const addresses = addressesAsked(sessions, keptUrls)
    try {
      const activity = await server.activity(addresses)
      patch({ activity, keptUrls, reached: new Map(Object.entries(activity.reached)), failure: '' })
    } catch (error) {
      patch({ keptUrls, failure: messageOf(error) })
    }
  }

  function refresh() {
    if (!server || document.visibilityState !== 'visible') return syncing
    syncing ??= sync().finally(() => {
      syncing = null
    })
    return syncing
  }

  async function changeHost(change, host) {
    try {
      await change(agents().activity?.workspace ?? '', host)
      patch({ hostFailure: '' })
      await sync()
    } catch (error) {
      patch({ hostFailure: messageOf(error) })
    }
  }

  async function open() {
    if (agents().isOpen) return showWindow(MODELESS_WINDOWS.agents.id)
    patch({ isOpen: true })
    if (!server) return
    timer = setInterval(refresh, REFRESH_MS)
    await refresh()
  }

  function close() {
    clearInterval(timer)
    patch({ isOpen: false })
  }

  function watchWhileOpen() {
    if (server && agents().isOpen) timer = setInterval(refresh, REFRESH_MS)
    return () => clearInterval(timer)
  }

  return {
    isAvailable: Boolean(server),
    setView: (view) => patch({ view }),
    allowHost: (host) => changeHost(server.allowHost, host),
    revokeHost: (host) => changeHost(server.revokeHost, host),
    watchWhileOpen,
    open,
    close,
  }
}
