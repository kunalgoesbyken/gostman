import { create } from 'zustand'
import { DIALOG_TEXT } from '../shell/dialogText'
import { GIT_SESSION_TEXT, GIT_TEXT } from './gitText'
import { useAppStore } from '../../store/appStore'
import { messageOf } from '../response/responseError'
import { copyToClipboard } from '../../hooks/useClipboardCopy'
import { unifiedLines } from '../response/lineDiff'
import { summaryText } from './changeSummary'
import { saveEdits } from '../storage/saveEdits'
import { createNewestRequest } from '../newestRequest'

export const TAB_CHANGES = 'changes'
export const TAB_BRANCHES = 'branches'
export const TAB_STASHES = 'stashes'
export const TAB_HISTORY = 'history'
export const TAB_REMOTES = 'remotes'

const DIFF_FILE_LIMIT = 40

const NO_STATE = { installed: true, installHint: '', hasFolder: false, isRepo: false, problem: '', restricted: false, branch: '', ahead: 0, behind: 0, changes: [], remotes: [] }

const INITIAL_STATE = {
  isOpen: false,
  isBusy: false,
  state: NO_STATE,
  tab: TAB_CHANGES,
  selection: null,
  diff: null,
  conflict: null,
  branches: [],
  stashes: [],
  history: { path: '', commits: [], version: null },
  output: '',
  commitMessage: '',
}

export const useGitStore = create(() => INITIAL_STATE)

const git = () => useGitStore.getState()
const patch = (changes) => useGitStore.setState(changes)
const app = () => useAppStore.getState()
const alertFailure = (error) => app().showAlert(GIT_TEXT.title, messageOf(error), DIALOG_TEXT.ok, 'warning')

export const openGit = () => patch({ isOpen: true })

export const isStaged = (change) => !change.conflict && !change.untracked && change.index !== '.'
const diffTextOf = (diff) => (diff.review ? unifiedLines(diff.before, diff.after).map((line) => line.text).join('\n') : diff.text)

export const hasWorktreeChange = (change) => change.untracked || (!change.conflict && change.worktree !== '.')

export function createGitActions(backend) {
  const beginSelection = createNewestRequest()
  const beginLog = createNewestRequest()
  const beginVersion = createNewestRequest()
  const beginComparison = createNewestRequest()

  async function answerNewest(begin, load, show) {
    const isNewest = begin()
    try {
      const answer = await load()
      if (isNewest()) patch(show(answer))
    } catch (error) {
      if (isNewest()) alertFailure(error)
    }
  }

  function beginHistory() {
    beginVersion()
    return beginLog()
  }

  function clearSelection() {
    beginSelection()
    patch({ selection: null, diff: null, conflict: null })
  }

  async function refreshState() {
    patch({ state: await backend.state() })
  }

  async function loadTab(tab, path = '') {
    if (tab === TAB_BRANCHES) patch({ branches: await backend.branches() })
    if (tab === TAB_STASHES) patch({ stashes: await backend.stashes() })
    if (tab === TAB_HISTORY) {
      const isNewest = beginHistory()
      const commits = await backend.log(path)
      if (isNewest()) patch({ history: { path, commits, version: null } })
    }
  }

  async function refresh() {
    await refreshState()
    if (git().state.isRepo) await loadTab(git().tab, git().history.path)
  }

  async function perform(operation, { filesChange = false, done = null } = {}) {
    patch({ isBusy: true })
    let succeeded = false
    try {
      if (filesChange) {
        await saveEdits()
        app().suspendPersistence()
      }
      const output = await operation()
      patch({ output: typeof output === 'string' ? output : '' })
      succeeded = true
    } catch (error) {
      alertFailure(error)
    } finally {
      await refresh().catch(() => {})
      if (succeeded && done && !git().output.trim()) patch({ output: done(git().state) })
      patch({ isBusy: false })
    }
    return succeeded
  }

  async function stagedDiffText() {
    const { changes } = git().state
    const staged = changes.filter(isStaged)
    const chosen = staged.length > 0 ? staged : changes.filter((change) => !change.conflict)
    const parts = []
    for (const change of chosen.slice(0, DIFF_FILE_LIMIT)) {
      const diff = await backend.diff(change.path, staged.length > 0, change.untracked)
      if (!diff.binary) parts.push(`# ${change.path}\n${diffTextOf(diff)}`)
    }
    return parts.join('\n')
  }

  const confirmThen = (title, message, run, confirmText) => app().showConfirm(title, message, run, null, 'destructive', confirmText)

  async function select(change, staged) {
    patch({ selection: { path: change.path, staged, untracked: change.untracked, conflict: change.conflict }, diff: null, conflict: null })
    if (change.conflict) return answerNewest(beginSelection, () => backend.conflict(change.path), (conflict) => ({ conflict }))
    return answerNewest(beginSelection, () => backend.diff(change.path, staged, change.untracked), (diff) => ({ diff }))
  }

  const reselect = async () => {
    const { selection, state } = git()
    const change = selection && state.changes.find((candidate) => candidate.path === selection.path)
    if (!change) return clearSelection()
    await select(change, isStaged(change) && (selection.staged || !hasWorktreeChange(change)))
  }

  const withReselect = (operation, options) => async (...args) => {
    const succeeded = await perform(() => operation(...args), options)
    await reselect()
    return succeeded
  }

  return {
    stagedDiffText,
    setCommitMessage: (message) => patch({ commitMessage: message }),
    refresh: () => refresh().catch((error) => alertFailure(error)),
    close: () => {
      patch({ isOpen: false })
      clearSelection()
    },
    refreshState,
    lastChange: (kind, id) => backend.lastChange(kind, id),
    setTab: async (tab) => {
      patch({ tab })
      await loadTab(tab).catch((error) => alertFailure(error))
    },
    select,
    stage: withReselect((paths) => backend.stage(paths)),
    unstage: withReselect((paths) => backend.unstage(paths)),
    stageAll: withReselect(() => backend.stageAll()),
    discard: (change) => confirmThen(
      GIT_SESSION_TEXT.discardTitle,
      GIT_SESSION_TEXT.discardMessage(change.path),
      withReselect(() => backend.discard(change.path, change.untracked), { filesChange: true }),
      GIT_SESSION_TEXT.discardConfirm,
    ),
    commit: withReselect((message, stageAll) => backend.commit(message, stageAll)),
    fetch: () => perform(() => backend.fetch(), { done: GIT_TEXT.fetched }),
    pull: () => perform(() => backend.pull(), { filesChange: true }),
    push: () => perform(() => backend.push(), { done: GIT_TEXT.pushed }),
    init: () => perform(() => backend.init()),
    createBranch: (name) => perform(() => backend.createBranch(name), { filesChange: true }),
    switchBranch: (name, remote) => perform(() => backend.switchBranch(name, remote), { filesChange: true }),
    deleteBranch: (name) => confirmThen(
      GIT_SESSION_TEXT.deleteBranchTitle,
      GIT_SESSION_TEXT.deleteBranchMessage(name),
      () => perform(() => backend.deleteBranch(name, false)),
      GIT_SESSION_TEXT.deleteBranchConfirm,
    ),
    saveStash: (message) => perform(() => backend.saveStash(message), { filesChange: true }),
    applyStash: (index) => perform(() => backend.stashAction('apply', index), { filesChange: true }),
    popStash: (index) => perform(() => backend.stashAction('pop', index), { filesChange: true }),
    dropStash: (index) => confirmThen(
      GIT_SESSION_TEXT.dropStashTitle,
      GIT_SESSION_TEXT.dropStashMessage,
      () => perform(() => backend.stashAction('drop', index)),
      GIT_SESSION_TEXT.dropStashConfirm,
    ),
    showHistory: async (path) => {
      patch({ tab: TAB_HISTORY, history: { path, commits: [], version: null } })
      await answerNewest(beginHistory, () => backend.log(path), (commits) => ({ history: { path, commits, version: null } }))
    },
    showVersion: async (commit) => {
      const { path } = git().history
      await answerNewest(beginVersion, () => backend.version(commit.hash, path), (version) => ({ history: { ...git().history, version: { ...version, commit } } }))
    },
    compareVersion: async (commit) => {
      const { path, version } = git().history
      if (!version) return
      const loadCompared = async () => (commit ? { commit, content: (await backend.version(commit.hash, path)).content } : null)
      await answerNewest(beginComparison, loadCompared, (compare) => {
        const { history } = git()
        return history.version?.commit === version.commit ? { history: { ...history, version: { ...history.version, compare } } } : {}
      })
    },
    restoreVersion: (commit) => {
      const { path } = git().history
      confirmThen(
        GIT_SESSION_TEXT.restoreTitle,
        GIT_SESSION_TEXT.restoreMessage(path, commit.short),
        () => perform(() => backend.restoreVersion(commit.hash, path), { filesChange: true }),
        GIT_SESSION_TEXT.restoreConfirm,
      )
    },
    resolve: withReselect((path, content) => backend.resolve(path, content), { filesChange: true }),
    abortMerge: () => confirmThen(
      GIT_SESSION_TEXT.abortMergeTitle,
      GIT_SESSION_TEXT.abortMergeMessage,
      () => perform(() => backend.abortMerge(), { filesChange: true }),
      GIT_SESSION_TEXT.abortMergeConfirm,
    ),
    addRemote: (name, url) => perform(() => backend.addRemote(name, url)),
    setRemoteUrl: (name, url) => perform(() => backend.setRemoteUrl(name, url)),
    openPullRequest: () => perform(() => backend.openPullRequest()),
    copyBranchSummary: async () => {
      try {
        const branch = await backend.branchChanges()
        const text = summaryText(branch.changes, { base: branch.base, more: branch.more })
        if (await copyToClipboard(text)) patch({ output: GIT_TEXT.summary.copiedPullRequest })
      } catch (error) {
        alertFailure(error)
      }
    },
    createRepository: (name, isPrivate) => perform(async () => (await backend.createRepository(name, isPrivate)) || GIT_TEXT.createRepositoryOpened),
  }
}
