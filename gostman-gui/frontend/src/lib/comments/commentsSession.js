import { create } from 'zustand'
import { COMMENTS_TEXT as TEXT } from './commentsText'
import { DIALOG_TEXT } from '../shell/dialogText'
import { messageOf } from '../response/responseError'
import { createNewestRequest } from '../newestRequest'
import { useAppStore } from '../../store/appStore'

export const TARGET_REQUEST = 'request'
export const TARGET_FOLDER = 'folder'

export const targetKey = (kind, id) => `${kind}:${id}`

const NO_THREADS = []
const NO_COUNTS = new Map()

const EMPTY = {
  supported: false,
  ignored: false,
  truncated: false,
  failure: '',
  textLimit: 0,
  problems: NO_THREADS,
  byTarget: NO_COUNTS,
  openCounts: NO_COUNTS,
}

export const useCommentsStore = create(() => EMPTY)

const patch = (changes) => useCommentsStore.setState(changes)

function indexed(loaded) {
  const byTarget = new Map()
  const openCounts = new Map()
  for (const thread of loaded.threads) {
    const key = targetKey(thread.target.kind, thread.target.id)
    byTarget.set(key, [...(byTarget.get(key) ?? NO_THREADS), thread])
    if (!thread.resolved) openCounts.set(key, (openCounts.get(key) ?? 0) + 1)
  }
  return { supported: loaded.supported, ignored: loaded.ignored, truncated: loaded.truncated, failure: '', textLimit: loaded.textLimit, problems: loaded.problems, byTarget, openCounts }
}

export const useThreadsOf = (kind, id) => useCommentsStore((state) => state.byTarget.get(targetKey(kind, id)) ?? NO_THREADS)

export const useOpenThreadCount = (kind, id) => useCommentsStore((state) => state.openCounts.get(targetKey(kind, id)) ?? 0)

export function createCommentActions(storage) {
  const { comments } = storage

  const beginLoad = createNewestRequest()

  async function load(path) {
    const isNewest = beginLoad()
    if (!path) return patch(EMPTY)
    try {
      const loaded = await comments.load()
      if (isNewest()) patch(indexed(loaded))
    } catch (error) {
      if (isNewest()) patch({ failure: TEXT.loadFailed(messageOf(error)) })
    }
  }

  async function perform(operation) {
    try {
      await operation()
    } catch (error) {
      useAppStore.getState().showAlert(TEXT.title, TEXT.saveFailed(messageOf(error)), DIALOG_TEXT.ok, 'warning')
      return false
    }
    await load(useAppStore.getState().workspaceStatus?.path)
    return true
  }

  return {
    load,
    identity: () => storage.git.identity().catch(() => ({ name: '', email: '' })),
    add: (kind, id, author, text) => perform(() => comments.add(kind, id, author, text)),
    reply: (thread, author, text) => perform(() => comments.reply(thread, author, text)),
    resolve: (thread, author, resolved) => perform(() => comments.resolve(thread, author, resolved)),
    remove: (thread) => useAppStore.getState().showConfirm(
      TEXT.deleteTitle,
      TEXT.deleteMessage,
      () => perform(() => comments.remove(thread)),
      null,
      'destructive',
      TEXT.deleteConfirm,
    ),
  }
}
