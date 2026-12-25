import { useMemo } from 'react'
import { deepestLevel } from '../../lib/json/jsonTree'
import { settingOfDepth } from '../../lib/json/jsonDepth'
import { adoptSetting, useTreeEpoch } from '../../lib/json/jsonTreeView'

export function useBodyTree({ body, filter, highlight, onRememberDepth }) {
  const { view, formatted, json } = body
  const { filtered, treeView, debouncedPath, baseDepth, defaultDepth } = filter
  const treeValue = view === 'pretty' && formatted.text === null && !highlight ? (filtered ? filtered.value : json) : null
  const hasTree = treeValue !== null && typeof treeValue === 'object'
  const nesting = useMemo(() => (hasTree ? deepestLevel(treeValue) : 0), [hasTree, treeValue])
  const epoch = useTreeEpoch(treeView, filtered ? debouncedPath : '', hasTree, nesting)
  const rememberDepth = onRememberDepth ? () => {
    const setting = settingOfDepth(epoch.depth)
    adoptSetting(epoch, setting)
    onRememberDepth(setting)
  } : null
  return { epoch, nesting, baseDepth, defaultDepth, rememberDepth }
}
