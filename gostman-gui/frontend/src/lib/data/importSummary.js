import { asArray, isPlainObject } from '../dataUtils'
import { collectionFolders, ownedVariableCount } from '../variables/environmentScope'
import { isBlankScope, settingKindsOf } from '../request/inheritance'
import { SCOPE_SETTING_KINDS } from '../request/scopeSettingKinds'

const withSettings = (folders) => folders.filter((folder) => !isBlankScope(folder))

const settingKinds = (folders) => {
  const present = new Set(folders.flatMap(settingKindsOf))
  return Object.keys(SCOPE_SETTING_KINDS).filter((kind) => present.has(kind))
}

export function countImported(data) {
  const folders = asArray(data.folders)
  const collections = collectionFolders(folders)
  const inner = folders.filter((folder) => !collections.includes(folder))
  const collectionsWithSettings = withSettings(collections)
  const foldersWithSettings = withSettings(inner)
  return {
    collections: collections.length,
    folders: inner.length,
    requests: asArray(data.requests).length,
    environments: asArray(data.environments).length,
    globals: asArray(data.globals).length,
    flows: asArray(data.flows).length,
    variables: (isPlainObject(data.variables) ? Object.keys(data.variables).length : 0) + ownedVariableCount(folders),
    collectionSettings: collectionsWithSettings.length,
    folderSettings: foldersWithSettings.length,
    settingKinds: settingKinds([...collectionsWithSettings, ...foldersWithSettings]),
  }
}
