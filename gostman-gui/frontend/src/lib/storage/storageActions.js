import { DIALOG_TEXT } from '../shell/dialogText'
import { createCommentActions } from '../comments/commentsSession'
import { createGitActions } from '../git/gitSession'
import { STORAGE_ACTIONS_TEXT, WORKSPACE_TEXT as TEXT } from './workspaceText'
import { TREE_TEXT } from '../tree/treeText'
import { messageOf } from '../response/responseError'
import { useAppStore } from '../../store/appStore'

const CLONE_PLACEHOLDER = 'https://github.com/owner/repository.git'
const TRUST_DECLINED = 'trust was not granted'

const store = () => useAppStore.getState()

function showProblems(problems) {
  if (problems.length === 0) return
  const title = TREE_TEXT.unreadableTitle(problems.length)
  store().showAlert(title, [STORAGE_ACTIONS_TEXT.skippedNote, ...problems.map(STORAGE_ACTIONS_TEXT.describeProblem)].join('\n'), DIALOG_TEXT.ok, 'warning')
}

export function createStorageActions(backend, attempt) {
  const { storage } = backend
  if (!storage) return null

  function switchStorage(change) {
    const { folders, environments, activeEnvironmentId } = store()
    const switched = storage.change(async () => {
      await backend.saveFolders(folders)
      await backend.saveEnvironments(environments, activeEnvironmentId)
      const status = await change()
      store().enterWorkspace(status)
      return status
    })
    store().suspendPersistence()
    return switched
  }

  const report = (notice) => (notice.includes('\n') ? store().showAlert(TEXT.noticesTitle, notice) : store().showNotice(notice))

  const switchAndReport = async (change) => {
    const status = await switchStorage(change)
    if (status.notice) report(status.notice)
    showProblems(status.problems)
  }

  const pickThen = (use) => async () => {
    const path = await storage.pickFolder()
    if (path) await switchAndReport(() => use(path))
  }

  const clone = attempt(TEXT.cloneFailed, async (address) => {
    const parent = await storage.pickFolder()
    if (parent) await switchAndReport(() => storage.git.clone(address.trim(), parent))
  })

  const promptClone = () => store().showPrompt(STORAGE_ACTIONS_TEXT.cloneTitle, STORAGE_ACTIONS_TEXT.cloneMessage, '', CLONE_PLACEHOLDER, (address) => {
    if (address?.trim()) clone(address)
  }, STORAGE_ACTIONS_TEXT.cloneConfirm)

  const git = createGitActions(storage.git)
  const comments = createCommentActions(storage)

  const refreshProcessEnv = async () => {
    if (backend.processEnv) store().setProcessEnv(await backend.processEnv.read())
  }

  const isTrustDeclined = (error) => messageOf(error) === TRUST_DECLINED

  const grantTrust = async () => {
    try {
      await storage.trust()
      return true
    } catch (error) {
      if (isTrustDeclined(error)) return false
      throw error
    }
  }

  const trustThen = (afterTrust) => attempt(TEXT.trustFailed, async () => {
    if (!(await grantTrust())) return
    store().liftRestriction()
    await refreshProcessEnv()
    store().showNotice(TEXT.trusted)
    afterTrust?.()
    await git.refreshState()
  })

  const confirmTrustThen = (afterTrust) => store().showConfirm(
    STORAGE_ACTIONS_TEXT.trustTitle,
    STORAGE_ACTIONS_TEXT.trustMessage,
    trustThen(afterTrust),
    null,
    'default',
    STORAGE_ACTIONS_TEXT.trustConfirm,
  )

  const confirmTrust = () => confirmTrustThen()

  const adopt = (status) => store().adoptWorkspaceStatus(status)

  const pin = attempt(TEXT.pinFailed, async (path, pinned) => adopt(await storage.pin(path, pinned)))

  const rename = attempt(TEXT.renameFailed, async (path, name) => adopt(await storage.rename(path, name)))

  const forget = attempt(TEXT.forgetFailed, async (path) => {
    adopt(await storage.forget(path))
    store().leaveWorkspace(path)
  })

  const reveal = attempt(TEXT.revealFailed, (path) => storage.reveal(path))

  const promptRename = (entry) => store().showPrompt(
    TEXT.renameTitle,
    TEXT.renameMessage,
    entry.name,
    '',
    (name) => rename(entry.path, name ?? ''),
    DIALOG_TEXT.rename,
  )

  const confirmForget = (entry) => store().showConfirm(
    TEXT.forgetTitle,
    TEXT.forgetMessage(entry.name),
    () => forget(entry.path),
    null,
    'destructive',
    TEXT.forgetConfirm,
  )

  const refresh = attempt(TEXT.listFailed, async () => {
    const status = await storage.status()
    adopt(status)
    if (status.notice) store().showAlert(TEXT.alertTitle, status.notice, DIALOG_TEXT.ok, 'warning')
  })

  const reopen = attempt(TEXT.openFailed, (path) => switchAndReport(() => storage.openFolder(path)))

  const adoptDiskChange = attempt(TEXT.reloadFailed, async () => {
    if (!store().hydrated) return
    const [data, status] = await Promise.all([backend.load(), storage.status()])
    store().hydrate(data)
    adopt(status)
    store().showNotice(status.problems.length > 0 ? TEXT.diskReloadedWithProblems(status.problems.length) : TEXT.diskReloaded)
  })

  const cycle = (step) => {
    const reachable = store().workspaceStatus.workspaces.filter((entry) => !entry.missing)
    if (reachable.length < 2) return
    const index = reachable.findIndex((entry) => entry.current)
    const from = index < 0 && step < 0 ? 0 : index
    reopen(reachable[(from + step + reachable.length) % reachable.length].path)
  }

  return {
    refresh,
    followDisk: () => storage.onDiskChange(adoptDiskChange),
    cycle,
    openSwitcher: () => store().setWorkspaceMenuOpen(true),
    confirmTrust,
    confirmTrustThen,
    git,
    comments,
    promptClone,
    showProblems,
    pin,
    promptRename,
    confirmForget,
    reveal,
    openFolder: attempt(TEXT.openFailed, pickThen(storage.openFolder)),
    saveToFolder: attempt(TEXT.saveFailed, pickThen(storage.saveToFolder)),
    reopen,
    reload: attempt(TEXT.reloadFailed, () => switchAndReport(storage.reload)),
    close: attempt(TEXT.closeFailed, () => switchAndReport(storage.close)),
  }
}
