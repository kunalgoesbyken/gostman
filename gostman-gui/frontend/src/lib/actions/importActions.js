import { SCOPE_GLOBAL } from '../variables/variableScopes'
import { placedAfterRoot } from '../tree/treeMoves'
import { ownedVariableCount, scopedFolderNames, scopedImport } from '../variables/environmentScope'
import { describeCounts } from '../data/importCounts'
import { ACTIVE_IMPORT_TEXT, IMPORT_RESULT_TEXT, IMPORT_TEXT, REIMPORT_TEXT, fileReadsParts } from '../data/importText'
import { readBaselines, withBaselines, writeBaselines } from '../data/importBaseline'
import { appliedPlan, baselineOwnersOf, baselinesOf, planReimport, splitCollectionLevel, withoutMatched } from '../data/importMatch'
import { newHostsOf, outcomeShifts, reachOf } from '../data/importReach'
import { isRequestDirty } from '../request/requestChanges'
import { requestAfterPast } from '../response/pastRequest'
import { isFlowDirty } from '../flows/edit'
import { changesBetween, moveChanges, snapshotOf } from '../data/importUndo'
import { isBlankScope } from '../request/inheritance'
import { isFlowTab, isSpecTab } from '../../store/selectors'
import { addingRequests, reportingProgress } from '../data/importProgress'
import { withImportedSettings } from '../data/importedSettings'
import { notesIn, remark, warningsIn, withoutRemarksOn } from '../data/importRemarks'
import { countImported } from '../data/importSummary'
import { DIALOG_TEXT } from '../shell/dialogText'
import { WORKSPACE_ACTIONS_TEXT as TEXT } from '../workspaceActionsText'

const loadImportExport = () => import('../data/importExport')

const idsOf = (items) => items.map((item) => item.id)

export const UPDATED = 'updated'

const ANSWER_UPDATE = 'update'
const ANSWER_COPY = 'copy'
const ANSWER_CANCEL = 'cancel'
const ANSWER_LEAVE = 'leave'

const scopedNote = (data) => {
  const names = scopedFolderNames(data)
  return [
    ...(names.environments.length > 0 ? [IMPORT_RESULT_TEXT.scopedEnvironments(names.environments)] : []),
    ...(names.variables.length > 0 ? [IMPORT_RESULT_TEXT.scopedVariables(names.variables)] : []),
  ]
}

const leavingOutActive = (data, kinds, withoutActiveRequests) => ({
  ...withoutActiveRequests(data),
  remarks: [remark(ACTIVE_IMPORT_TEXT.leftOut(kinds)), ...withoutRemarksOn(data.remarks, kinds)],
})

export function createImportActions(ctx) {
  const { backend, store, attempt } = ctx

  const dirtyRequestIds = () => new Set(store().tabs
    .filter((tab) => !isFlowTab(tab) && !isSpecTab(tab) && tab.request.id)
    .filter((tab) => isRequestDirty(requestAfterPast(tab), store().requests.find((request) => request.id === tab.request.id)))
    .map((tab) => tab.request.id))

  const askAboutMatches = (plans, collection) => new Promise((resolve) => {
    const same = plans.filter((plan) => plan.sameName > 1)
    const held = plans.some(REIMPORT_TEXT.hasHeld) || collection.isHeld
    store().showConfirm(
      REIMPORT_TEXT.title(plans),
      [
        REIMPORT_TEXT.message,
        ...plans.map(REIMPORT_TEXT.summary),
        ...same.map(REIMPORT_TEXT.sameName),
        ...(collection.isHeld ? [REIMPORT_TEXT.collectionHeld] : []),
        REIMPORT_TEXT.safe,
        ...(held ? [REIMPORT_TEXT.held] : []),
      ],
      () => resolve(ANSWER_COPY),
      () => resolve(ANSWER_CANCEL),
      'outline',
      REIMPORT_TEXT.addCopy,
      { text: REIMPORT_TEXT.update(plans.length), run: () => resolve(ANSWER_UPDATE) },
    )
  })

  const askAboutHeld = (plans, collection) => new Promise((resolve) => {
    store().showConfirm(
      REIMPORT_TEXT.heldTitle,
      [REIMPORT_TEXT.heldMessage, ...REIMPORT_TEXT.heldLines(plans, collection)],
      () => resolve(ANSWER_UPDATE),
      () => resolve(ANSWER_CANCEL),
      'outline',
      REIMPORT_TEXT.apply,
      { text: REIMPORT_TEXT.leave, run: () => resolve(ANSWER_LEAVE) },
    )
  })

  const addData = async (data, { keepActive = false } = {}) => {
    const { requests, folders } = data
    if (requests.length > 0) await addingRequests(requests.length, async () => store().upsertRequests(await backend.saveRequests(requests)))
    store().mergeFolders(folders)
    if (data.flows?.length > 0) await ctx.flows.addImported(data.flows)
    store().adoptCollectionSettings(data.settings)
    const environments = store().mergeEnvironments(data.environments, 'collection', { keepActive })
    const globals = store().mergeEnvironments(data.globals, SCOPE_GLOBAL, { keepActive })
    const skippedEnvironments = environments.skipped
    const skippedGlobals = globals.skipped
    const variablesMerged = store().mergeCollectionVariables(data.variables, data.variablesMeta)
    const warnings = [
      ...(variablesMerged ? [] : [TEXT.skippedCollectionVariables]),
      ...[...skippedEnvironments, ...skippedGlobals].map(TEXT.skippedEnvironment),
      ...[...environments.joined, ...globals.joined].map(IMPORT_RESULT_TEXT.joinedEnvironment),
      ...warningsIn(data.remarks),
    ]
    const counts = countImported(data)
    const merged = {
      ...counts,
      environments: counts.environments - skippedEnvironments.length,
      globals: counts.globals - skippedGlobals.length,
      variables: variablesMerged ? counts.variables : ownedVariableCount(data.folders),
    }
    return { summary: TEXT.imported(describeCounts(merged)), notes: [...scopedNote(data), ...notesIn(data.remarks), ...warnings], hasWarnings: warnings.length > 0, first: requests[0], isEmpty: requests.length + folders.length === 0 }
  }

  const dirtyFlowIds = () => new Set(store().tabs.filter((tab) => isFlowTab(tab) && isFlowDirty(tab.flowDraft, store().flows.find((flow) => flow.id === tab.flowId))).map((tab) => tab.flowId))

  const dirty = () => ({ requests: dirtyRequestIds(), flows: dirtyFlowIds() })

  const reversible = (changes, moveBaselines) => {
    let applied = changes
    let reverted = []
    const undo = async () => {
      const result = await moveChanges(ctx, applied, true, dirty())
      reverted = [...reverted, ...result.moved]
      applied = applied.filter((change) => !result.moved.includes(change))
      moveBaselines(result.moved, true)
      return result.kept > 0 ? REIMPORT_TEXT.undoKept(result.kept) : null
    }
    const redo = async () => {
      const result = await moveChanges(ctx, reverted, false, dirty())
      applied = [...applied, ...result.moved]
      reverted = reverted.filter((change) => !result.moved.includes(change))
      moveBaselines(result.moved, false)
    }
    return { undo, redo }
  }

  const ownersByRequest = (entries) => {
    const owners = new Map()
    for (const entry of entries) owners.set(entry.requestId, [...(owners.get(entry.requestId) ?? []), entry])
    return owners
  }

  const baselineMover = (owners, redone = {}) => (moved, toBefore) => {
    const all = toBefore ? readBaselines() : withBaselines(readBaselines(), redone)
    const groups = new Map()
    for (const change of moved.filter((item) => item.kind === 'request')) {
      for (const { collection, key, before, after } of owners.get(change.id) ?? []) {
        if (!groups.has(collection)) groups.set(collection, { ...all[collection] })
        const hash = toBefore ? before : after
        if (hash === undefined) delete groups.get(collection)[key]
        else groups.get(collection)[key] = hash
      }
    }
    writeBaselines({ ...all, ...Object.fromEntries(groups) }, store().folders)
  }

  const present = ({ summary, notes, hasWarnings, first }, step) => {
    ctx.tree.record({ message: summary, ...step })
    if (hasWarnings) {
      store().showAlert(TEXT.importComplete, [summary, ...notes].join('\n'), DIALOG_TEXT.ok, 'warning')
      return
    }
    if (notes.length > 0) {
      store().showNotice(summary, ctx.tree.undo, { label: TEXT.importDetails, run: () => store().showAlert(TEXT.importComplete, [summary, ...notes].join('\n'), DIALOG_TEXT.ok, 'success') })
      return
    }
    if (first) store().showNotice(summary, ctx.tree.undo, { label: TEXT.openFirstRequest, run: () => store().openRequestTab(first) })
  }

  const updateCollections = async (plans, collection, remainder) => {
    const hasHeld = plans.some(REIMPORT_TEXT.hasHeld) || collection.isHeld
    const answer = hasHeld ? await askAboutHeld(plans, collection) : ANSWER_LEAVE
    if (answer === ANSWER_CANCEL) return false
    const includeHeld = answer === ANSWER_UPDATE
    const chosen = plans.map((plan) => appliedPlan(plan, includeHeld))
    const rest = includeHeld ? remainder : collection.safe
    const earlier = readBaselines()
    const before = snapshotOf(store())
    const created = chosen.flatMap((plan) => plan.created)
    const patches = chosen.flatMap((plan) => plan.patches)
    const written = [...chosen.flatMap((plan) => plan.replacements.map(({ next }) => next)), ...chosen.flatMap((plan) => plan.additions)]
    const groupBaselines = baselinesOf(rest)
    const baselines = withBaselines(withBaselines(readBaselines(), Object.fromEntries(chosen.map((plan) => [plan.candidate, plan.baseline]))), groupBaselines)
    const owners = ownersByRequest(chosen.flatMap((plan) => plan.owners.map(({ key, requestId }) => ({ requestId, collection: plan.candidate, key, before: earlier[plan.candidate]?.[key], after: plan.baseline[key] }))))

    store().addFolders(created)
    store().patchFolders(patches.map(({ id, patch }) => ({ id, ...patch })))
    if (written.length > 0) await addingRequests(written.length, async () => store().upsertRequests(await backend.saveRequests(written)))
    const added = await addData(rest, { keepActive: true })
    await backend.saveFolders(store().folders)
    writeBaselines(baselines, store().folders)

    const { undo, redo } = reversible(changesBetween(before, snapshotOf(store())), baselineMover(owners, groupBaselines))

    const message = [REIMPORT_TEXT.done(chosen, includeHeld), ...(added.isEmpty ? [] : [added.summary])].join(' ')
    ctx.tree.record({ message, undo, redo })
    if (added.notes.length > 0) store().showAlert(TEXT.importComplete, [message, ...added.notes].join('\n'), DIALOG_TEXT.ok, added.hasWarnings ? 'warning' : 'success')
    return UPDATED
  }

  const addImported = attempt(TEXT.importFailed, async (imported) => {
    await ctx.tree.shareOrder()
    const workspacePath = store().workspaceStatus.path
    const data = scopedImport(placedAfterRoot(store(), withImportedSettings(imported, workspacePath)), workspacePath)
    const dirty = dirtyRequestIds()
    const reach = reachOf(store())
    const existingFlows = new Map(store().flows.map((flow) => [flow.name, flow.id]))
    const plansFor = (isTaken, holdNew) => {
      const matched = planReimport(
        { folders: store().folders, requests: store().requests },
        data,
        { baselines: readBaselines(), isEdited: (request) => dirty.has(request.id), reach: { ...reach, isTaken }, newId: () => crypto.randomUUID() },
      )
      const remainder = withoutMatched(data, matched, existingFlows)
      const folders = [...store().folders, ...matched.flatMap((plan) => plan.created)]
      const collection = splitCollectionLevel(remainder, { isOpen: isBlankScope(store().collectionSettings), currentVariables: store().collectionVariables, isTaken, environments: store().environments, globalEnvironments: store().globalEnvironments, folders, holdNew })
      return { matched, remainder, collection }
    }
    let found = plansFor(reach.isTaken, false)
    if (found.matched.length > 0 && outcomeShifts(store(), found.matched, found.collection.safe)) found = plansFor(() => true, true)
    const { matched, remainder, collection } = found
    if (matched.length > 0) {
      const hosts = newHostsOf(store(), matched, [{ includeHeld: false, rest: collection.safe }, { includeHeld: true, rest: remainder }])
      const plans = matched.map((plan, index) => ({ ...plan, newHosts: hosts[index] }))
      const answer = await askAboutMatches(plans, collection)
      if (answer === ANSWER_CANCEL) return false
      if (answer === ANSWER_UPDATE) return updateCollections(plans, collection, remainder)
    }
    const earlierBaselines = readBaselines()
    const importedBaselines = withBaselines(earlierBaselines, baselinesOf(data))
    const owners = ownersByRequest(baselineOwnersOf(data).map((owner) => ({ ...owner, before: earlierBaselines[owner.collection]?.[owner.key] })))
    const before = snapshotOf(store())
    const added = await addData(data)
    writeBaselines(importedBaselines, store().folders)
    present(added, reversible(changesBetween(before, snapshotOf(store())), baselineMover(owners)))
    return true
  })

  const askAboutActive = (data, { activeKindsOf, countActiveRequests, fileReadPathsOf, withoutActiveRequests }) => new Promise((resolve) => {
    const kinds = activeKindsOf(data)
    const proceed = (chosen) => async () => {
      resolve((await addImported(chosen)) ?? true)
    }
    store().showConfirm(
      ACTIVE_IMPORT_TEXT.title(kinds),
      [ACTIVE_IMPORT_TEXT.message(countActiveRequests(data), kinds), ...fileReadsParts(fileReadPathsOf(data))],
      proceed(data),
      () => resolve(false),
      'outline',
      ACTIVE_IMPORT_TEXT.withThem(kinds),
      { text: ACTIVE_IMPORT_TEXT.withoutThem(kinds), run: proceed(leavingOutActive(data, kinds, withoutActiveRequests)) },
    )
  })

  const addReviewed = async (data) => {
    const importExport = await loadImportExport()
    const active = await reportingProgress(IMPORT_TEXT.checkingRequests, (report) => importExport.countActiveRequestsInSlices(data, report))
    if (active > 0) return askAboutActive(data, importExport)
    return (await addImported(data)) ?? true
  }

  const importData = attempt(TEXT.importFailed, async (imported) => {
    const { sanitizeImportInSlices } = await loadImportExport()
    const existing = { requestIds: idsOf(store().requests), folderIds: idsOf(store().folders), flows: store().flows }
    return addReviewed(await reportingProgress(IMPORT_TEXT.readingRequests, (report) => sanitizeImportInSlices(imported, existing, report)))
  })

  const importShared = async (imported) => {
    const { keepingOwnVariables } = await import('../data/shareContent')
    return importData(keepingOwnVariables(imported, store().environments, store().folders))
  }

  return { addReviewed, importData, importShared }
}
