import { useAppStore } from '../../store/appStore'
import { receiveOpenFile } from '../data/openLink'
import { OPENED_PATHS_TEXT as TEXT } from './workspaceText'

const store = () => useAppStore.getState()

const fileNameOf = (path) => path.split(/[\\/]/).pop()

const whenHydrated = () => new Promise((resolve) => {
  if (store().hydrated) {
    resolve()
    return
  }
  const stop = useAppStore.subscribe((state) => {
    if (!state.hydrated) return
    stop()
    resolve()
  })
})

function describeProblem({ reason, name, detail, count }) {
  switch (reason) {
    case 'missing':
      return TEXT.missing(name)
    case 'noWorkspace':
      return TEXT.noWorkspace(name)
    case 'tooMany':
      return TEXT.tooMany(count)
    default:
      return TEXT.unreadable({ name, detail })
  }
}

export function createOpenedPathHandler({ storage, storageActions, goToRequest }) {
  async function enter(root) {
    await whenHydrated()
    if ((await storage.status()).path !== root) {
      await storageActions.reopen(root)
      if ((await storage.status()).path !== root) return false
    }
    await whenHydrated()
    return true
  }

  async function openWorkspace({ root, file }) {
    if (!(await enter(root))) return
    if (!file) return
    const requestId = await storage.requestAt(file)
    if (requestId) goToRequest(requestId)
    else store().showNotice(TEXT.notRequest(fileNameOf(file)), null, null, true)
  }

  function openImport(file) {
    store().dismissNotice()
    receiveOpenFile(file)
  }

  return async (item) => {
    if (item.kind === 'workspace') await openWorkspace(item)
    else if (item.kind === 'import') openImport(item.import)
    else store().showNotice(describeProblem(item))
  }
}
