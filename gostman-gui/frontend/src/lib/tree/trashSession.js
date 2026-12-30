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
import { isChosen } from '../variables/environmentScope'
import { subtreeOf } from './folderContents'
import { SCOPE_COLLECTION, SCOPE_GLOBAL } from '../scripting/scopes'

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

const freshIds = (items, taken) => new Map(items.filter((item) => taken.some((candidate) => candidate.id === item.id)).map((item) => [item.id, crypto.randomUUID()]))

const restoreChoices = (choices, folderOf, environmentOf) => choices.forEach(([folderId, environmentId]) => {
  const restoredId = environmentOf(environmentId)
  if (app().environments.some((environment) => environment.id === restoredId)) app().setEnvironmentChoice(folderOf(folderId), restoredId)
})

function restoreScopes({ environments, specLinks, choices }, folderOf) {
  const restored = environments.map((environment) => withFreshId({ ...environment, folderId: folderOf(environment.folderId) }, app().environments))
  const renamed = new Map(environments.map((environment, index) => [environment.id, restored[index].id]))
  restored.forEach((environment) => app().addEnvironmentTo(SCOPE_COLLECTION, environment))
  restoreChoices(choices, folderOf, (id) => renamed.get(id) ?? id)
  Object.entries(specLinks).forEach(([folderId, link]) => app().setSpecLink(folderOf(folderId), link))
}

async function restoreTree(backend, { item, tree }) {
  const parentId = existingFolderId(item.parentId)
  const listed = [item, ...tree.folders]
  const folderIds = freshIds(listed, app().folders)
  const requestIds = freshIds(tree.requests, app().requests)
  const folderOf = (id) => folderIds.get(id) ?? id
  const folders = listed.map((folder, index) => ({ ...folder, id: folderOf(folder.id), parentId: index === 0 ? parentId : folderOf(folder.parentId) }))
  const requests = tree.requests.map((request) => normalizeRequest({ ...request, id: requestIds.get(request.id) ?? request.id, folderId: folderOf(request.folderId) }))
  app().addFolders(folders)
  try {
    await backend.saveFolders(app().folders)
    if (requests.length > 0) app().upsertRequests(await backend.saveRequests(requests))
  } catch (error) {
    app().removeFolders(folders.map((folder) => folder.id))
    await backend.deleteRequests(requests.map((request) => request.id)).catch(() => {})
    throw error
  }
  restoreScopes(tree, folderOf)
}

async function restoreFolder(backend, entry) {
  if (entry.tree) return restoreTree(backend, entry)
  const { item, childRequestIds, childFolderIds, environmentIds = [], choices = [], specLink = null } = entry
  const parentId = existingFolderId(item.parentId)
  const folder = withFreshId({ ...item, parentId }, app().folders)
  app().addFolders([folder])
  const adopted = app().requests.filter((request) => childRequestIds.includes(request.id) && (request.folderId || '') === parentId)
  if (adopted.length > 0) app().upsertRequests(await backend.saveRequests(adopted.map((request) => ({ ...request, folderId: folder.id }))))
  const adoptedFolders = app().folders.filter((candidate) => childFolderIds.includes(candidate.id) && (candidate.parentId || '') === parentId && candidate.id !== folder.id)
  app().patchFolders(adoptedFolders.map((candidate) => ({ id: candidate.id, parentId: folder.id })))
  const adoptedEnvironments = app().environments.filter((environment) => environmentIds.includes(environment.id) && (environment.folderId || '') === parentId)
  adoptedEnvironments.forEach((environment) => app().updateEnvironment(SCOPE_COLLECTION, environment.id, { folderId: folder.id }))
  restoreChoices(choices, () => folder.id, (id) => id)
  if (specLink) app().setSpecLink(folder.id, specLink)
}

function restoreEnvironment({ item, scope, wasActive }) {
  const list = scope === SCOPE_GLOBAL ? app().globalEnvironments : app().environments
  const environment = withFreshId(item, list)
  app().addEnvironmentTo(scope, environment)
  if (wasActive) app().restoreActiveEnvironment(scope, environment)
}

const entryOf = (kind, item, extra = {}) => createEntry(kind, item, extra, Date.now())

const choicesTouching = (folderIds, environmentIds) => (
  Object.entries(app().environmentChoices).filter(([folderId, environmentId]) => folderIds.has(folderId) || environmentIds.has(environmentId))
)

const scopedTo = (folderIds) => app().environments.filter((environment) => folderIds.has(environment.folderId))

const specLinksOf = (folderIds) => Object.fromEntries(Object.entries(app().specLinks).filter(([folderId]) => folderIds.has(folderId)))

const folderEntry = (folder) => {
  const { requests, folders, specLinks } = app()
  const childRequestIds = requests.filter((request) => request.folderId === folder.id).map((request) => request.id)
  const childFolderIds = folders.filter((candidate) => candidate.parentId === folder.id).map((candidate) => candidate.id)
  const environmentIds = scopedTo(new Set([folder.id])).map((environment) => environment.id)
  return entryOf(KIND_FOLDER, foldersWithoutSecrets([folder])[0], {
    childRequestIds, childFolderIds, environmentIds, choices: choicesTouching(new Set([folder.id]), new Set()), specLink: specLinks[folder.id] ?? null,
  })
}

const treeEntry = (folder) => {
  const { folders, requests } = subtreeOf(app(), folder.id)
  const folderIds = new Set(folders.map((candidate) => candidate.id))
  const environments = scopedTo(folderIds)
  const [root, ...inside] = foldersWithoutSecrets(folders)
  const choices = choicesTouching(folderIds, new Set(environments.map((environment) => environment.id)))
  return entryOf(KIND_FOLDER, root, { tree: { folders: inside, requests, environments: withoutSecretValues(environments), choices, specLinks: specLinksOf(folderIds) } })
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

export const keepEnvironment = async (scope, environment, wasActive) => (
  (await keep([entryOf(KIND_ENVIRONMENT, withoutSecretValues([environment])[0], { scope, wasActive })]))[0]
)

export const keepFlow = async (flow) => (await keep([entryOf(KIND_FLOW, flow)]))[0]

export const keepSpec = async (spec) => (await keep([entryOf(KIND_SPEC, spec)]))[0]

export async function keepItems(requests, folders, trees = []) {
  const ids = await keep([...requests.map(requestEntry), ...folders.map(folderEntry), ...trees.map(treeEntry)])
  const split = requests.length + folders.length
  return { requests: ids.slice(0, requests.length), folders: ids.slice(requests.length, split), trees: ids.slice(split) }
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

const isActiveEnvironment = (scope, environment) => (
  scope === SCOPE_GLOBAL ? app().activeGlobalEnvironmentId === environment.id : isChosen(app(), environment)
)

export async function deleteEnvironment(scope, environment) {
  let id
  try {
    id = await keepEnvironment(scope, environment, isActiveEnvironment(scope, environment))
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
