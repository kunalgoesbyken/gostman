import { asArray, isPlainObject } from '../dataUtils'
import { collectionFolders, ownedVariableCount } from '../variables/environmentScope'
import { isBlankScope } from '../request/inheritance'

const withSettings = (folders) => folders.filter((folder) => !isBlankScope(folder)).length

export function countImported(data) {
  const folders = asArray(data.folders)
  const collections = collectionFolders(folders)
  const inner = folders.filter((folder) => !collections.includes(folder))
  return {
    collections: collections.length,
    folders: inner.length,
    requests: asArray(data.requests).length,
    environments: asArray(data.environments).length,
    globals: asArray(data.globals).length,
    flows: asArray(data.flows).length,
    variables: (isPlainObject(data.variables) ? Object.keys(data.variables).length : 0) + ownedVariableCount(folders),
    collectionSettings: withSettings(collections),
    folderSettings: withSettings(inner),
  }
}
