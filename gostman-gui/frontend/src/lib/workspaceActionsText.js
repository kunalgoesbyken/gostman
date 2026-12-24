import english from '../../../../locales/en/workspaceActions.json'
import { messages } from './i18n/core'

const MAX_NAMES = 3

const namesOf = (t, names) => {
  const listed = names.slice(0, MAX_NAMES).join(', ')
  return names.length > MAX_NAMES ? t('workspaceActions.moreNames', { names: listed, count: names.length - MAX_NAMES }) : listed
}

const text = messages('workspaceActions', english, (t) => ({
  workspaceActions: {
    saveAllFailed: (names) => t('workspaceActions.saveAllFailed', { count: names.length, names: namesOf(t, names) }),
    clearHistoryMessage: (requests, calls) => t('workspaceActions.clearHistoryMessage', {
      count: requests,
      requests: t('workspaceActions.requestCount', { count: requests }),
      calls: t('workspaceActions.callCount', { count: calls }),
    }),
    deleteFolderMessage: (name, requests, subfolders, parent) => {
      const counts = { name, requests: t('workspaceActions.requestCount', { count: requests }), subfolders: t('workspaceActions.subfolderCount', { count: subfolders }) }
      if (requests + subfolders === 0) return t('workspaceActions.deleteFolderEmpty', { name })
      return parent === null ? t('workspaceActions.deleteFolderToTop', counts) : t('workspaceActions.deleteFolderToParent', { ...counts, parent })
    },
  },
}))

export const WORKSPACE_ACTIONS_TEXT = text.workspaceActions
