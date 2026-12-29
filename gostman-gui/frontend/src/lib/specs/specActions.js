import { withoutActiveContent } from '../secrets/activeContent'
import { CONTRACT_TEXT } from '../request/checksText'
import { checksContract, watchesSpec } from './contractCheck'
import { parseJSON } from '../dataUtils'
import { DIALOG_TEXT } from '../shell/dialogText'
import { compareText } from '../i18n/format'
import { remark } from '../data/importRemarks'
import { UPDATED } from '../actions/importActions'
import { reportingProgress } from '../data/importProgress'
import { mapInSlices } from '../data/importSlices'
import { IMPORT_TEXT } from '../data/importText'
import { createSpecClient } from './openapiSpec'
import { specSource } from './specDocument'
import { normalizeRequest } from '../request/request'
import { canSyncOperations, createLink, diffSpec, keptSnapshot, linkEntry, selectedChanges, specPatch, syncLimitParams, upgradedLink } from './specSync'
import { SPEC_ALERTS, SPEC_TEXT } from './specText'
import { selectActiveVariables, useAppStore } from '../../store/appStore'
import { selectActiveTab } from '../../store/selectors'

const store = () => useAppStore.getState()
const idsOf = (items) => items.map((item) => item.id)

function missingVariables(variables) {
  const existing = parseJSON(selectActiveVariables(store()), {})
  return Object.fromEntries(Object.entries(variables || {}).filter(([name]) => !(name in existing)))
}

const owningRoot = ({ folders, variables }) => (
  folders.map((folder, index) => (index === 0 ? { ...folder, collectionVariables: JSON.stringify(variables || {}, null, 2) } : folder))
)

const sharedVariables = (result) => (result.folders.length > 0 ? {} : missingVariables(result.variables))

function folderForTag(tag, rootId, created) {
  if (tag === '') return rootId
  const known = [...store().folders, ...created].find((folder) => folder.name === tag && folder.parentId === rootId)
  if (known) return known.id
  const folder = { id: crypto.randomUUID(), name: tag, isOpen: false, parentId: rootId }
  created.push(folder)
  return folder.id
}

export function createSpecActions({ backend, attempt, addImported, amendHistory }) {
  const client = createSpecClient(backend)

  const importSpec = attempt(SPEC_ALERTS.importFailed, async (result) => {
    const { sanitizeImportInSlices } = await import('../data/importExport')
    const existing = { requestIds: idsOf(store().requests), folderIds: idsOf(store().folders), flows: store().flows }
    const sanitized = await reportingProgress(IMPORT_TEXT.readingRequests, (report) => (
      sanitizeImportInSlices({ ...result, folders: owningRoot(result), variables: sharedVariables(result) }, existing, report)
    ))
    const { source, hash, operations, specId } = result.spec
    const canSync = canSyncOperations(operations)
    const data = source && !canSync ? { ...sanitized, remarks: [...sanitized.remarks, remark(SPEC_TEXT.syncLimitNote(syncLimitParams(operations)))] } : sanitized
    const imported = await addImported(data)
    if (!imported || imported === UPDATED || !source) return
    const folderId = data.folders[0].id
    linkFollowsHistory(folderId)
    if (!canSync) {
      store().setSpecLink(folderId, { ...createLink(source, hash, []), sync: false, ...(specId && { specId }) })
      return
    }
    const present = new Set(idsOf(store().requests))
    const linked = data.requests.map((request, index) => [operations[index], request]).filter(([, request]) => present.has(request.id))
    const entries = await reportingProgress(IMPORT_TEXT.linkingRequests, (report) => (
      mapInSlices(linked, ([operation, request]) => [operation.key, linkEntry(request.id, operation.hash, request, operation.operationId)], report)
    ))
    store().setSpecLink(folderId, { ...createLink(source, hash, entries), ...(specId && { specId }) })
    await rememberSnapshot(folderId, source)
  })

  function linkFollowsHistory(folderId) {
    let removed = null
    amendHistory({
      undo: () => {
        if (store().folders.some((folder) => folder.id === folderId)) return
        removed = store().specLinks[folderId] ?? null
        store().removeSpecLink(folderId)
      },
      redo: () => {
        if (removed) store().setSpecLink(folderId, removed)
        removed = null
      },
    })
  }

  const fetchSnapshot = async (source) => keptSnapshot(await client.text(source).catch(() => undefined))

  async function rememberSnapshot(folderId, source) {
    const snapshot = await fetchSnapshot(source)
    const link = store().specLinks[folderId]
    if (snapshot && link) store().setSpecLink(folderId, { ...link, snapshot })
  }

  const changesSince = async (link, snapshot) => {
    if (!link.snapshot || !snapshot) return null
    return client.diff({ text: link.snapshot }, { text: snapshot }).catch(() => null)
  }

  async function planUpdates(folderId) {
    const saved = store().specLinks[folderId]
    if (!saved?.source) throw new Error(SPEC_TEXT.sourceMissing)
    const link = upgradedLink(saved, store().requests)
    store().setSpecLink(folderId, link)
    const [summary, snapshot] = await Promise.all([client.summary(link.source), fetchSnapshot(link.source)])
    return { ...diffSpec(link, summary.operations, store().requests), hash: summary.hash, snapshot, changes: await changesSince(link, snapshot) }
  }

  const check = attempt(SPEC_ALERTS.syncTitle, async (folderId) => {
    store().openSpecDialog({ mode: 'sync', folderId, plan: await planUpdates(folderId) })
  })

  async function removeRequests(items, ops) {
    if (items.length === 0) return
    const ids = items.map((item) => item.requestId)
    await backend.deleteRequests(ids)
    store().removeRequests(ids)
    items.forEach((item) => { delete ops[item.key] })
  }

  async function updateRequests(items, generated, ops) {
    const rewritten = items.map((item) => {
      const current = store().requests.find((candidate) => candidate.id === item.requestId)
      return normalizeRequest({ ...current, ...specPatch(generated.get(item.newKey).request) })
    })
    if (rewritten.length === 0) return
    const saved = await backend.saveRequests(rewritten)
    store().upsertRequests(saved)
    items.forEach((item, index) => {
      const { operation } = generated.get(item.newKey)
      store().patchOpenRequest(saved[index].id, specPatch(saved[index]))
      delete ops[item.key]
      ops[operation.key] = linkEntry(saved[index].id, operation.hash, saved[index], operation.operationId)
    })
  }

  async function addRequests(operations, generated, rootId, ops) {
    const created = []
    const requests = operations.map((operation) => {
      const entry = generated.get(operation.key)
      return normalizeRequest({ ...entry.request, folderId: folderForTag(entry.operation.tag, rootId, created) })
    })
    if (requests.length === 0) return
    store().mergeFolders(created)
    const saved = await backend.saveRequests(requests)
    store().upsertRequests(saved)
    operations.forEach((operation, index) => {
      ops[operation.key] = linkEntry(saved[index].id, operation.hash, saved[index], operation.operationId)
    })
  }

  const apply = attempt(SPEC_ALERTS.syncTitle, async (folderId, plan, selected) => {
    const link = store().specLinks[folderId]
    const picks = selectedChanges(plan, selected)
    const keys = [...picks.added.map((operation) => operation.key), ...picks.changed.map((item) => item.newKey)]
    const fetched = keys.length > 0 ? await client.requestsFor(link.source, keys) : { requests: [], operations: [] }
    const generated = new Map(fetched.operations.map((operation, index) => [operation.key, { operation, request: withoutActiveContent(fetched.requests[index]) }]))
    const ops = { ...link.ops }
    await removeRequests(picks.removed, ops)
    await updateRequests(picks.changed, generated, ops)
    await addRequests(picks.added, generated, folderId, ops)
    store().setSpecLink(folderId, { ...link, hash: plan.hash, syncedAt: new Date().toISOString(), ops, snapshot: plan.snapshot || link.snapshot })
    store().closeSpecDialog()
    store().showAlert(SPEC_ALERTS.appliedTitle, SPEC_ALERTS.applied({
      added: picks.added.length,
      changed: picks.changed.length,
      removed: picks.removed.length,
    }), DIALOG_TEXT.ok, 'success')
  })

  const sourceFor = (address) => (address.startsWith('http://') || address.startsWith('https://') ? { url: address } : { path: address })

  const linkAddress = (folder) => attempt(CONTRACT_TEXT.linkTitle, async (input) => {
    const address = input.trim()
    if (address === '') return
    const source = sourceFor(address)
    const summary = await client.summary(source)
    store().setSpecLink(folder.id, { ...createLink(source, summary.hash, []), sync: false })
    store().showNotice(CONTRACT_TEXT.linked(folder.name))
  })

  const linkFolder = (folder) => store().showPrompt(CONTRACT_TEXT.linkTitle, CONTRACT_TEXT.linkMessage, '', SPEC_TEXT.addressPlaceholder, linkAddress(folder), CONTRACT_TEXT.linkConfirm)

  const toggleContract = (folderId) => {
    const link = store().specLinks[folderId]
    store().setSpecLink(folderId, { ...link, contract: !checksContract(link) })
  }

  const toggleWatch = (folderId) => {
    const link = store().specLinks[folderId]
    store().setSpecLink(folderId, { ...link, watch: !watchesSpec(link) })
  }

  const browse = (source) => store().openSpecDialog({ mode: 'view', source })

  const browseFolder = (folderId) => browse(store().specLinks[folderId].source)

  const lintLatest = () => {
    const active = selectActiveTab(store())
    if (active?.specId) {
      store().openSpecDialog({ mode: 'view', source: specSource(active.specDraft), tab: 'lint' })
      return
    }
    const linked = Object.values(store().specLinks).filter((link) => link.source)
    if (linked.length === 0) {
      store().showAlert(SPEC_ALERTS.lintTitle, SPEC_TEXT.lintNoSpec)
      return
    }
    const [newest] = linked.sort((a, b) => compareText(b.syncedAt || '', a.syncedAt || ''))
    store().openSpecDialog({ mode: 'view', source: newest.source, tab: 'lint' })
  }

  const sendToTab =(detail, variables) => {
    store().mergeActiveVariables(missingVariables(variables))
    store().openRequestTab({ ...detail.request, id: '', folderId: '' })
    store().closeSpecDialog()
  }

  return {
    read: client.read,
    summary: client.summary,
    operation: client.operation,
    schema: client.schema,
    lint: client.lint,
    diff: client.diff,
    text: client.text,
    openDiff: (newSource, newName) => store().openSpecDialog({ mode: 'diff', newSource, newName }),
    lintLatest,
    importSpec,
    check,
    planUpdates,
    hash: client.hash,
    apply,
    toggleContract,
    toggleWatch,
    linkFolder,
    browse,
    browseFolder,
    sendToTab,
  }
}
