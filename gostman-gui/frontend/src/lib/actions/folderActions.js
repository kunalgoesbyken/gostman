import { forgetKept, keepItems, offerUndo } from '../tree/trashSession'
import { ROW_FOLDER, ROW_REQUEST, folderDepth } from '../tree/collectionTree'
import { countKinds, outermostEntries } from '../tree/treeSelection'
import { hasOwnSettings, insideOf, subtreeOf } from '../tree/folderContents'
import { TREE_TEXT } from '../tree/treeText'
import { DIALOG_TEXT } from '../shell/dialogText'
import { WORKSPACE_ACTIONS_TEXT as TEXT } from '../workspaceActionsText'
import { joinedNotes, linkNote, usedNote } from './deletionNotes'

const DESTRUCTIVE = 'destructive'
const OUTLINE = 'outline'

const idsOf = (entries, kind) => entries.filter((entry) => entry.kind === kind).map((entry) => entry.id)

export function createFolderActions({ backend, store, attempt, promptForName }) {
  async function liftChildren(folder) {
    const moved = store().requests
      .filter((request) => request.folderId === folder.id)
      .map((request) => ({ ...request, folderId: folder.parentId || '' }))
    if (moved.length > 0) await backend.saveRequests(moved)
    store().deleteFolder(folder.id)
  }

  async function restoreFiles(requests, kept) {
    try {
      await backend.saveRequests(requests)
    } catch {
      return
    }
    await forgetKept(kept)
  }

  async function removeKeepingContents(requests, folders) {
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
  }

  async function removeWithContents(requests, folders) {
    const parts = folders.map((folder) => subtreeOf(store(), folder.id))
    const doomed = [...requests, ...parts.flatMap((part) => part.requests)]
    const kept = await keepItems(requests, [], folders)
    const entries = [...kept.requests, ...kept.trees]
    try {
      if (doomed.length > 0) await backend.deleteRequests(doomed.map((request) => request.id))
    } catch (error) {
      await restoreFiles(doomed, entries)
      throw error
    }
    store().deleteFolderTree(parts.flatMap((part) => part.folders).map((folder) => folder.id), doomed.map((request) => request.id))
    offerUndo(entries)
  }

  async function remove(entries, withContents) {
    const { requests: loaded, folders: all } = store()
    const chosen = withContents ? outermostEntries(entries, all, loaded) : entries
    const requestIds = new Set(idsOf(chosen, ROW_REQUEST))
    const parentOf = new Map(all.map((folder) => [folder.id, folder.parentId || '']))
    const requests = loaded.filter((request) => requestIds.has(request.id))
    const folders = idsOf(chosen, ROW_FOLDER)
      .sort((first, second) => folderDepth(second, parentOf) - folderDepth(first, parentOf))
      .map((id) => all.find((candidate) => candidate.id === id))
      .filter(Boolean)
    return withContents ? removeWithContents(requests, folders) : removeKeepingContents(requests, folders)
  }

  function confirmRemoval(entries, { title, failure, message, choice, onDone }) {
    const requestIds = idsOf(entries, ROW_REQUEST)
    const folderIds = idsOf(entries, ROW_FOLDER)
    const run = attempt(failure, remove)
    const start = (withContents) => async () => {
      await run(entries, withContents)
      onDone?.()
    }
    const inside = insideOf(store(), folderIds, { folders: new Set(folderIds), requests: new Set(requestIds) })
    if (inside.requests.length + inside.folders.length === 0) {
      store().showConfirm(title, joinedNotes(message(inside), linkNote(store, requestIds), usedNote(store, requestIds, folderIds)), start(false), null, DESTRUCTIVE)
      return
    }
    const insideIds = inside.requests.map((request) => request.id)
    const always = [linkNote(store, requestIds), usedNote(store, requestIds, folderIds)]
    const withContents = [linkNote(store, insideIds, requestIds), always[1] ? '' : usedNote(store, insideIds, inside.folders.map((folder) => folder.id))].filter(Boolean)
    const settings = folderIds.some((id) => hasOwnSettings(store().folders.find((folder) => folder.id === id) ?? {})) ? TEXT.deleteSettingsNote : ''
    store().showConfirm(
      title,
      [choice(inside), settings, ...always, withContents.length > 0 && TEXT.deleteContentsNote(joinedNotes(...withContents))].filter(Boolean),
      start(false),
      null,
      OUTLINE,
      TEXT.deleteKeepContents,
      { text: TEXT.deleteWithContents, variant: DESTRUCTIVE, run: start(true) },
    )
  }

  function createFolder(parentId = '') {
    const title = parentId ? TEXT.newSubfolder : TEXT.newFolder
    promptForName(title, TEXT.folderName, '', (name) => store().addFolder(name, parentId), DIALOG_TEXT.create)
  }

  function renameFolder(folder) {
    promptForName(TEXT.renameFolder, TEXT.folderName, folder.name, (name) => store().renameFolder(folder.id, name))
  }

  function deleteFolder(folder) {
    const parent = store().folders.find((candidate) => candidate.id === folder.parentId)
    const text = (inside) => TEXT.deleteFolderMessage(folder.name, inside, parent ? parent.name : null)
    confirmRemoval([{ kind: ROW_FOLDER, id: folder.id }], { title: TEXT.deleteFolder, failure: TEXT.deleteFolderFailed, message: text, choice: text })
  }

  function deleteItems(entries, onDone) {
    const { requests, folders } = countKinds(entries)
    const subject = TREE_TEXT.deleteSubject(requests, folders)
    confirmRemoval(entries, {
      title: TREE_TEXT.deleteManyTitle,
      failure: TREE_TEXT.deleteManyFailed,
      message: () => TREE_TEXT.deleteManyMessage(subject),
      choice: (inside) => TEXT.deleteManyChoice(subject, inside),
      onDone,
    })
  }

  return { createFolder, renameFolder, deleteFolder, deleteItems }
}
