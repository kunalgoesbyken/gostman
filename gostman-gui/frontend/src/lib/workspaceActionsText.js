import english from '../../../../locales/en/workspaceActions.json'
import { messages } from './i18n/core'

const MAX_NAMES = 3

const namesOf = (t, names) => {
  const listed = names.slice(0, MAX_NAMES).join(', ')
  return names.length > MAX_NAMES ? t('workspaceActions.moreNames', { names: listed, count: names.length - MAX_NAMES }) : listed
}

const countsOf = (t, inside) => ({
  allRequests: t('workspaceActions.requestCount', { count: inside.requests.length }),
  allSubfolders: t('workspaceActions.subfolderCount', { count: inside.folders.length }),
  requests: t('workspaceActions.requestCount', { count: inside.direct.requests }),
  subfolders: t('workspaceActions.subfolderCount', { count: inside.direct.folders }),
})

const text = messages('workspaceActions', english, (t) => ({
  workspaceActions: {
    saveAllFailed: (names) => t('workspaceActions.saveAllFailed', { count: names.length, names: namesOf(t, names) }),
    clearHistoryMessage: (requests, calls) => t('workspaceActions.clearHistoryMessage', {
      count: requests,
      requests: t('workspaceActions.requestCount', { count: requests }),
      calls: t('workspaceActions.callCount', { count: calls }),
    }),
    deleteFolderMessage: (name, inside, parent) => {
      if (inside.requests.length + inside.folders.length === 0) return t('workspaceActions.deleteFolderEmpty', { name })
      return t(parent === null ? 'workspaceActions.deleteFolderChoiceToTop' : 'workspaceActions.deleteFolderChoiceToParent', { name, parent, ...countsOf(t, inside) })
    },
    deleteContentsNote: (notes) => t('workspaceActions.deleteContentsNote', { notes }),
    deleteManyChoice: (subject, inside) => t('workspaceActions.deleteManyChoice', { subject, ...countsOf(t, inside) }),
  },
}))

export const WORKSPACE_ACTIONS_TEXT = text.workspaceActions
