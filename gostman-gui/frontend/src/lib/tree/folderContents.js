import { buildCollectionTree, foldersIn, requestsIn } from './collectionTree'
import { hasActiveSettings } from '../request/inheritance'
import { parseRows } from '../request/rows'
import { ownedVariableCount } from '../variables/environmentScope'

const NOTHING_CHOSEN = { folders: new Set(), requests: new Set() }

export function subtreeOf({ folders, requests, sharedOrder }, folderId) {
  const tree = buildCollectionTree(folders, requests, sharedOrder)
  const found = { folders: [], requests: [] }
  const seen = new Set()
  const visit = (folder) => {
    if (seen.has(folder.id)) return
    seen.add(folder.id)
    found.folders.push(folder)
    found.requests.push(...requestsIn(tree, folder.id))
    foldersIn(tree, folder.id).forEach(visit)
  }
  const root = folders.find((folder) => folder.id === folderId)
  if (root) visit(root)
  return found
}

const uniqueById = (items) => [...new Map(items.map((item) => [item.id, item])).values()]

export function insideOf(state, folderIds, chosen = NOTHING_CHOSEN) {
  const roots = new Set(folderIds)
  const parts = folderIds.map((id) => subtreeOf(state, id))
  const requests = uniqueById(parts.flatMap((part) => part.requests)).filter((request) => !chosen.requests.has(request.id))
  const folders = uniqueById(parts.flatMap((part) => part.folders)).filter((folder) => !roots.has(folder.id) && !chosen.folders.has(folder.id))
  return {
    requests,
    folders,
    direct: {
      requests: requests.filter((request) => roots.has(request.folderId)).length,
      folders: folders.filter((folder) => roots.has(folder.parentId)).length,
    },
  }
}

export const hasOwnSettings = (folder) => (
  hasActiveSettings(folder) || parseRows(folder.variables).length > 0 || ownedVariableCount([folder]) > 0
)
