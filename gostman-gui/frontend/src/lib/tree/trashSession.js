import { create } from 'zustand'
import { DIALOG_TEXT } from '../shell/dialogText'
import { normalizeRequest } from '../request/request'
import {
  KIND_ENVIRONMENT, KIND_FLOW, KIND_FOLDER, KIND_REQUEST, KIND_SPEC, TRASH_LIMIT, createEntry, parseTrash, pruned, serializeTrash,
} from './trash'
import { TRASH_TEXT as TEXT } from './trashText'
import { foldersWithoutSecrets, withoutSecretValues } from '../variables/variableScopes'
import { useAppStore } from '../../store/appStore'
import { messageOf } from '../response/responseError'

const INITIAL_STATE = { isOpen: false, entries: [], storage: null }

export const useTrashStore = create(() => INITIAL_STATE)

const trash = () => useTrashStore.getState()
const patch = (changes) => useTrashStore.setState(changes)
const app = () => useAppStore.getState()

const warn = (message) => app().showAlert(TEXT.title, message, DIALOG_TEXT.ok, 'warning')

async function readEntries() {
  return pruned(parseTrash(await trash().storage.read()), Date.now())
}

async function writeEntries(entries) {
  await trash().storage.write(serializeTrash(entries))
  patch({ entries })
}

const withFreshId = (item, taken) => (taken.some((candidate) => candidate.id === item.id) ? { ...item, id: crypto.randomUUID() } : item)

const existingFolderId = (folderId) => (app().folders.some((folder) => folder.id === folderId) ? folderId : '')

async function restoreRequest(backend, item) {
  const request = withFreshId({ ...item, folderId: existingFolderId(item.folderId) }, app().requests)
  app().upsertRequest(await backend.saveRequest(normalizeRequest(request)))
}

async function restoreFolder(backend, { item, childRequestIds, childFolderIds }) {
  const parentId = existingFolderId(item.parentId)
  const folder = withFreshId({ ...item, parentId }, app().folders)
  app().addFolders([folder])
  const adopted = app().requests.filter((request) => childRequestIds.includes(request.id) && (request.folderId || '') === parentId)
  if (adopted.length > 0) app().upsertRequests(await backend.saveRequests(adopted.map((request) => ({ ...request, folderId: folder.id }))))
  const adoptedFolders = app().folders.filter((candidate) => childFolderIds.includes(candidate.id) && (candidate.parentId || '') === parentId && candidate.id !== folder.id)
  app().patchFolders(adoptedFolders.map((candidate) => ({ id: candidate.id, parentId: folder.id })))
}

function restoreEnvironment({ item, scope }) {
  const list = scope === 'global' ? app().globalEnvironments : app().environments
  app().addEnvironmentTo(scope, withFreshId(item, list))
}

const entryOf = (kind, item, extra = {}) => createEntry(kind, item, extra, Date.now())

const folderEntry = (folder) => {
  const { requests, folders } = app()
  const childRequestIds = requests.filter((request) => request.folderId === folder.id).map((request) => request.id)
  const childFolderIds = folders.filter((candidate) => candidate.parentId === folder.id).map((candidate) => candidate.id)
  return entryOf(KIND_FOLDER, foldersWithoutSecrets([folder])[0], { childRequestIds, childFolderIds })
}

const requestEntry = (request) => entryOf(KIND_REQUEST, request)

let queue = Promise.resolve()

const exclusively = (task) => (trash().storage.exclusively ? trash().storage.exclusively(task) : task())

function serial(task) {
  const run = queue.then(() => exclusively(task))
  queue = run.catch(() => {})
  return run
}

function keep(entries) {
  if (entries.length === 0) return Promise.resolve([])
  if (entries.length > TRASH_LIMIT) return Promise.reject(new Error(TEXT.keepTooMany(TRASH_LIMIT)))
  return serial(async () => {
    try {
      await writeEntries(pruned([...(await readEntries()), ...entries], Date.now()))
    } catch (error) {
      throw new Error(TEXT.keepFailed(messageOf(error)))
    }
    return entries.map((entry) => entry.id)
  })
}

export const keepRequests = (requests) => keep(requests.map(requestEntry))

export const keepFolder = async (folder) => (await keep([folderEntry(folder)]))[0]

export const keepEnvironment = async (scope, environment) => (await keep([entryOf(KIND_ENVIRONMENT, withoutSecretValues([environment])[0], { scope })]))[0]

export const keepFlow = async (flow) => (await keep([entryOf(KIND_FLOW, flow)]))[0]

export const keepSpec = async (spec) => (await keep([entryOf(KIND_SPEC, spec)]))[0]

export async function keepItems(requests, folders) {
  const ids = await keep([...requests.map(requestEntry), ...folders.map(folderEntry)])
  return { requests: ids.slice(0, requests.length), folders: ids.slice(requests.length) }
}

export const forgetKept = (ids) => serial(async () => {
  const forgotten = new Set(ids)
  await writeEntries((await readEntries()).filter((entry) => !forgotten.has(entry.id)))
}).catch(() => {})

let restorers = {}

async function restoreEntries(ids) {
  const entries = await readEntries()
  const restored = new Set()
  let failure = null
  for (const id of ids) {
    const entry = entries.find((candidate) => candidate.id === id)
    if (!entry) continue
    try {
      await restorers[entry.kind](entry)
      restored.add(entry.id)
    } catch (error) {
      failure = error
      break
    }
  }
  if (restored.size > 0) await writeEntries(entries.filter((entry) => !restored.has(entry.id)))
  if (failure) throw failure
  return entries.find((entry) => restored.has(entry.id))
}

export async function undoKept(ids) {
  app().dismissNotice()
  try {
    const first = await serial(() => restoreEntries([...ids].reverse()))
    app().showNotice(ids.length === 1 && first ? TEXT.restored(first.name || TEXT.unnamed) : TEXT.restoredMany(ids.length))
  } catch (error) {
    warn(TEXT.restoreFailed(messageOf(error)))
  }
}

export const offerUndo = (ids) => app().showNotice(TEXT.movedToBin(ids.length), () => undoKept(ids))

export async function deleteEnvironment(scope, environment) {
  let id
  try {
    id = await keepEnvironment(scope, environment)
  } catch (error) {
    warn(messageOf(error))
    return
  }
  app().removeEnvironmentFrom(scope, environment.id)
  offerUndo([id])
}

export function createTrashActions(backend, { flows, specs }) {
  patch({ storage: backend.trash })

  restorers = {
    [KIND_REQUEST]: (entry) => restoreRequest(backend, entry.item),
    [KIND_FOLDER]: (entry) => restoreFolder(backend, entry),
    [KIND_ENVIRONMENT]: restoreEnvironment,
    [KIND_FLOW]: (entry) => flows.restore(entry.item),
    [KIND_SPEC]: (entry) => specs.restore(entry.item),
  }

  return {
    open: () => {
      patch({ isOpen: true })
      return serial(async () => writeEntries(await readEntries())).catch((error) => warn(TEXT.readFailed(messageOf(error))))
    },
    close: () => patch({ isOpen: false }),
    restore: async (id) => {
      try {
        const entry = await serial(() => restoreEntries([id]))
        if (entry) app().showNotice(TEXT.restored(entry.name || TEXT.unnamed))
      } catch (error) {
        warn(TEXT.restoreFailed(messageOf(error)))
      }
    },
    purge: (id) => serial(async () => writeEntries((await readEntries()).filter((entry) => entry.id !== id))).catch((error) => warn(TEXT.saveFailed(messageOf(error)))),
    empty: () => app().showConfirm(
      TEXT.emptyBinTitle,
      TEXT.emptyBinMessage,
      () => serial(() => writeEntries([])).catch((error) => warn(TEXT.saveFailed(messageOf(error)))),
      null,
      'destructive',
      TEXT.emptyBinConfirm,
    ),
    purgeExpired: () => serial(async () => writeEntries(await readEntries())).catch(() => {}),
  }
}
