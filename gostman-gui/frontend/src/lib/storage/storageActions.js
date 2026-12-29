import { DIALOG_TEXT } from '../shell/dialogText'
import { createCommentActions } from '../comments/commentsSession'
import { createGitActions } from '../git/gitSession'
import { STORAGE_ACTIONS_TEXT, WORKSPACE_TEXT as TEXT } from './workspaceText'
import { TREE_TEXT } from '../tree/treeText'
import { messageOf } from '../response/responseError'
import { cancelExecution } from '../run/execution'
import { retrySaves } from './saveHealth'
import { saveEdits } from './saveEdits'
import { whenHydrated } from './otherTabs'
import { leaveWorkspaceThen, onLeaveWorkspace } from './leaveWorkspace'
import { useAppStore } from '../../store/appStore'
import { REACH_ASKING, REACH_CHECKING, REACH_IDLE, hasUnsavedEdits, markSaved, skipUnchangedSaves } from './unsavedEdits'
import { GIT_TEXT } from '../git/gitText'

const TRUST_DECLINED = 'trust was not granted'

const store = () => useAppStore.getState()

function showProblems(problems) {
  if (problems.length === 0) return
  const title = TREE_TEXT.unreadableTitle(problems.length)
  store().showAlert(title, [STORAGE_ACTIONS_TEXT.skippedNote, ...problems.map(STORAGE_ACTIONS_TEXT.describeProblem)].join('\n'), DIALOG_TEXT.ok, 'warning')
}

export function createStorageActions(backend, attempt, holding) {
  const { storage } = backend
  if (!storage) return null

  const isSending = (state) => state.tabs.some((tab) => tab.pendingId)

  const cancelSends = () => new Promise((resolve) => {
    store().tabs.forEach((tab) => tab.pendingId && cancelExecution(backend, tab.pendingId))
    if (store().variablePrompt.isOpen) store().answerVariables(null)
    if (!isSending(store())) {
      resolve()
      return
    }
    const stopWaiting = useAppStore.subscribe((state) => {
      if (isSending(state)) return
      stopWaiting()
      resolve()
    })
  })

  const watchLeaving = () => onLeaveWorkspace({ stop: cancelSends, save: saveEdits })

  let switching = Promise.resolve()

  function switchStorage(change) {
    const switched = switching.then(() => storage.change(() => leaveWorkspaceThen(async () => {
      store().suspendPersistence()
      store().setReachState(REACH_IDLE)
      const status = await change()
      store().enterWorkspace(status)
      return status
    })))
    switching = switched.catch(() => {}).then(whenHydrated)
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

  const promptClone = () => store().showPrompt(STORAGE_ACTIONS_TEXT.cloneTitle, STORAGE_ACTIONS_TEXT.cloneMessage, '', GIT_TEXT.remotePlaceholder, (address) => {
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
    const notice = await storage.takeNotice()
    if (notice) store().showAlert(TEXT.startNoticeTitle, notice, DIALOG_TEXT.ok, 'warning')
  })

  const reopen = attempt(TEXT.openFailed, (path) => switchAndReport(() => storage.openFolder(path)))

  const loadFromDisk = async () => {
    const [data, status] = await Promise.all([backend.load(), storage.status()])
    store().hydrate(data)
    adopt(status)
    return status
  }

  const adoptDiskChange = attempt(TEXT.reloadFailed, () => holding(async () => {
    if (!store().hydrated || store().reachState !== REACH_IDLE) return
    const status = await loadFromDisk()
    store().showNotice(status.problems.length > 0 ? TEXT.diskReloadedWithProblems(status.problems.length) : TEXT.diskReloaded)
  }))

  const resave = async () => {
    const state = store()
    await Promise.all([
      backend.saveFolders(state.folders),
      backend.saveEnvironments(state.environments, state.activeEnvironmentId),
      backend.saveScopes(state.globalEnvironments, state.activeGlobalEnvironmentId, state.collectionVariables, state.collectionVariablesMeta),
      backend.saveCollectionSettings(state.collectionSettings),
    ])
    markSaved(state)
  }

  let returnNotices = null

  const finishReturn = async (keepEdits) => {
    const notices = returnNotices
    try {
      if (keepEdits) {
        await resave()
      } else {
        await loadFromDisk()
        skipUnchangedSaves()
      }
      store().showNotice(keepEdits ? notices.saved : notices.loaded)
    } finally {
      store().setReachState(REACH_IDLE)
      if (keepEdits) retrySaves()
    }
  }

  const settleReturn = async (notices) => {
    returnNotices = notices
    const edited = hasUnsavedEdits(store())
    if (edited && (await storage.diskChangedWhileAway())) {
      store().setReachState(REACH_ASKING)
      return
    }
    await finishReturn(edited)
  }

  const holdWrites = (task) => async (...args) => {
    store().setReachState(REACH_CHECKING)
    try {
      await task(...args)
    } finally {
      if (store().reachState === REACH_CHECKING) store().setReachState(REACH_IDLE)
    }
  }

  const relocate = holdWrites(async () => {
    const path = await storage.pickFolder()
    if (!path) return
    await storage.change(async () => adopt(await storage.relocate(path)))
    await settleReturn({ saved: TEXT.located, loaded: TEXT.locatedLoaded })
  })

  const adoptReach = attempt(TEXT.reloadFailed, async () => {
    if (store().reachState === REACH_CHECKING) return
    const wasGone = store().workspaceStatus.unreachable
    if (wasGone) store().setReachState(REACH_CHECKING)
    try {
      const status = await storage.status()
      adopt(status)
      if (status.unreachable) {
        store().setReachState(REACH_IDLE)
        return
      }
      if (!wasGone) return
      await settleReturn({ saved: TEXT.reachable, loaded: TEXT.reachableLoaded })
    } finally {
      if (store().reachState === REACH_CHECKING) store().setReachState(REACH_IDLE)
    }
  })

  const locate = attempt(TEXT.locateFailed, async () => {
    try {
      await relocate()
    } finally {
      if (store().workspaceStatus.unreachable) await adoptReach()
    }
  })

  const answerReturn = attempt(TEXT.reloadFailed, (keepEdits) => finishReturn(keepEdits))

  const cycle = (step) => {
    const reachable = store().workspaceStatus.workspaces.filter((entry) => !entry.missing)
    if (reachable.length < 2) return
    const index = reachable.findIndex((entry) => entry.current)
    const from = index < 0 && step < 0 ? 0 : index
    reopen(reachable[(from + step + reachable.length) % reachable.length].path)
  }

  return {
    watchLeaving,
    refresh,
    followDisk: () => storage.onDiskChange(adoptDiskChange),
    followReach: () => storage.onReachChange(adoptReach),
    locate,
    keepEdits: () => answerReturn(true),
    loadFiles: () => answerReturn(false),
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
