import { forgetKept, keepItems, offerUndo } from '../tree/trashSession'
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

  async function liftChildren(folder) {
    const moved = store().requests
      .filter((request) => request.folderId === folder.id)
      .map((request) => ({ ...request, folderId: folder.parentId || '' }))
    if (moved.length > 0) await backend.saveRequests(moved)
    store().deleteFolder(folder.id)
  }

  const removeFolder = attempt(TEXT.deleteFolderFailed, async (folder) => {
    const [kept] = (await keepItems([], [folder])).folders
    try {
      await liftChildren(folder)
    } catch (error) {
      await forgetKept([kept])
      throw error
    }
    offerUndo([kept])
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
    const requestIds = new Set(entries.filter((entry) => entry.kind === ROW_REQUEST).map((entry) => entry.id))
    const parentOf = new Map(store().folders.map((folder) => [folder.id, folder.parentId || '']))
    const chosen = new Set(entries.filter((entry) => entry.kind === ROW_FOLDER).map((entry) => entry.id))
    const deepestFirst = [...chosen].sort((first, second) => folderDepth(second, parentOf) - folderDepth(first, parentOf))
    const requests = store().requests.filter((request) => requestIds.has(request.id))
    const folders = deepestFirst.map((id) => store().folders.find((candidate) => candidate.id === id)).filter(Boolean)
    const kept = await keepItems(requests, folders)
    const pending = new Set([...kept.requests, ...kept.folders])
    try {
      if (requests.length > 0) {
        const ids = requests.map((request) => request.id)
        await backend.deleteRequests(ids)
        store().removeRequests(ids)
        kept.requests.forEach((id) => pending.delete(id))
      }
      for (const [index, folder] of folders.entries()) {
        await liftChildren(folder)
        pending.delete(kept.folders[index])
      }
    } catch (error) {
      await forgetKept([...pending])
      throw error
    }
    offerUndo([...kept.requests, ...kept.folders])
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
