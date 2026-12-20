import { SCOPE_GLOBAL } from '../variables/variableScopes'
import { placedAfterRoot } from '../tree/treeMoves'
import { ownedVariableCount, scopedFolderNames, scopedImport } from '../variables/environmentScope'
import { describeCounts } from '../data/importCounts'
import { ACTIVE_IMPORT_TEXT, IMPORT_RESULT_TEXT, IMPORT_TEXT, fileReadsParts } from '../data/importText'
import { addingRequests, reportingProgress } from '../data/importProgress'
import { withImportedSettings } from '../data/importedSettings'
import { notesIn, remark, warningsIn, withoutRemarksOn } from '../data/importRemarks'
import { countImported } from '../data/importSummary'
import { DIALOG_TEXT } from '../shell/dialogText'
import { WORKSPACE_ACTIONS_TEXT as TEXT } from '../workspaceActionsText'

const loadImportExport = () => import('../data/importExport')

const idsOf = (items) => items.map((item) => item.id)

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

  const addImported = attempt(TEXT.importFailed, async (imported) => {
    await ctx.tree.shareOrder()
    const workspacePath = store().workspaceStatus.path
    const data = scopedImport(placedAfterRoot(store(), withImportedSettings(imported, workspacePath)), workspacePath)
    const { requests, folders } = data
    if (requests.length > 0) await addingRequests(requests.length, async () => store().upsertRequests(await backend.saveRequests(requests)))
    store().mergeFolders(folders)
    if (data.flows?.length > 0) await ctx.flows.addImported(data.flows)
    store().adoptCollectionSettings(data.settings)
    const environments = store().mergeEnvironments(data.environments)
    const globals = store().mergeEnvironments(data.globals, SCOPE_GLOBAL)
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
    const summary = TEXT.imported(describeCounts(merged))
    const notes = [...scopedNote(data), ...notesIn(data.remarks), ...warnings]
    const first = requests[0]
    if (notes.length === 0 && first) {
      store().showNotice(summary, null, { label: TEXT.openFirstRequest, run: () => store().openRequestTab(first) })
      return
    }
    store().showAlert(TEXT.importComplete, [summary, ...notes].join('\n'), DIALOG_TEXT.ok, warnings.length > 0 ? 'warning' : 'success')
  })

  const askAboutActive = (data, { activeKindsOf, countActiveRequests, fileReadPathsOf, withoutActiveRequests }) => new Promise((resolve) => {
    const kinds = activeKindsOf(data)
    const proceed = (chosen) => async () => {
      await addImported(chosen)
      resolve(true)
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
    await addImported(data)
    return true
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
