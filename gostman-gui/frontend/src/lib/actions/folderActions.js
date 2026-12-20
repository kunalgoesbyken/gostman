import { keepFolder, keepRequest } from '../tree/trashSession'
import { ROW_FOLDER, ROW_REQUEST, folderDepth } from '../tree/collectionTree'
import { countKinds } from '../tree/treeSelection'
import { TREE_TEXT } from '../tree/treeText'
import { DIALOG_TEXT } from '../shell/dialogText'
import { WORKSPACE_ACTIONS_TEXT as TEXT } from '../workspaceActionsText'
import { joinedNotes, linkNote } from './deletionNotes'

const DESTRUCTIVE = 'destructive'

export function createFolderActions({ backend, store, attempt, promptForName }) {
  function folderDeletionMessage(folder) {
    const { requests, folders } = store()
    const requestCount = requests.filter((request) => request.folderId === folder.id).length
    const subfolderCount = folders.filter((candidate) => candidate.parentId === folder.id).length
    const parent = folders.find((candidate) => candidate.id === folder.parentId)
    return TEXT.deleteFolderMessage(folder.name, requestCount, subfolderCount, parent ? parent.name : null)
  }

  const removeFolder = attempt(TEXT.deleteFolderFailed, async (folder) => {
    await keepFolder(folder)
    const moved = store().requests
      .filter((request) => request.folderId === folder.id)
      .map((request) => ({ ...request, folderId: folder.parentId || '' }))
    if (moved.length > 0) await backend.saveRequests(moved)
    store().deleteFolder(folder.id)
  })

  function createFolder(parentId = '') {
    const title = parentId ? TEXT.newSubfolder : TEXT.newFolder
    promptForName(title, TEXT.folderName, '', (name) => store().addFolder(name, parentId), DIALOG_TEXT.create)
  }

  function renameFolder(folder) {
    promptForName(TEXT.renameFolder, TEXT.folderName, folder.name, (name) => store().renameFolder(folder.id, name))
  }

  function deleteFolder(folder) {
    store().showConfirm(
      TEXT.deleteFolder,
      folderDeletionMessage(folder),
      () => removeFolder(folder),
      null,
      DESTRUCTIVE,
    )
  }

  const removeItems = attempt(TREE_TEXT.deleteManyFailed, async (entries) => {
    const requestIds = entries.filter((entry) => entry.kind === ROW_REQUEST).map((entry) => entry.id)
    if (requestIds.length > 0) {
      await Promise.all(store().requests.filter((request) => requestIds.includes(request.id)).map(keepRequest))
      await backend.deleteRequests(requestIds)
      store().removeRequests(requestIds)
    }
    const parentOf = new Map(store().folders.map((folder) => [folder.id, folder.parentId || '']))
    const chosen = new Set(entries.filter((entry) => entry.kind === ROW_FOLDER).map((entry) => entry.id))
    const deepestFirst = [...chosen].sort((first, second) => folderDepth(second, parentOf) - folderDepth(first, parentOf))
    for (const id of deepestFirst) {
      const folder = store().folders.find((candidate) => candidate.id === id)
      if (folder) await removeFolder(folder)
    }
  })

  function deleteItems(entries, onDone) {
    const { requests, folders } = countKinds(entries)
    const requestIds = entries.filter((entry) => entry.kind === ROW_REQUEST).map((entry) => entry.id)
    store().showConfirm(
      TREE_TEXT.deleteManyTitle,
      joinedNotes(TREE_TEXT.deleteManyMessage(requests, folders), linkNote(store, requestIds)),
      async () => {
        await removeItems(entries)
        onDone?.()
      },
      null,
      DESTRUCTIVE,
    )
  }

  return { createFolder, renameFolder, deleteFolder, deleteItems }
}
