import { hostOf, isLoopbackHost } from '../scripting/destinations'
import { collectionIdOf } from '../variables/environmentScope'
import { parseVariableMap, placeholderNames, substitutePlaceholders } from '../variables/placeholders'
import { watchForLeaving } from '../storage/leaveWorkspace'
import { readStoredJSON, writeStored } from '../storage/storage'
import { dataColumns } from './runData'
import { changesData } from './runner'
import { RUNNER_TEXT as TEXT } from './runnerText'
import { variableTextFor } from '../../store/selectors'
import { useAppStore } from '../../store/appStore'

const STORAGE_KEY = 'gostman.runAcknowledged'
const UNRESOLVED = '{'

const acknowledged = () => {
  const stored = readStoredJSON(STORAGE_KEY, [])
  return new Set(Array.isArray(stored) ? stored : [])
}

const remember = (collectionIds) => writeStored(STORAGE_KEY, JSON.stringify([...new Set([...acknowledged(), ...collectionIds])]))

function knownVariables(state, request, columns) {
  const known = new Map(parseVariableMap(variableTextFor(state, request)))
  columns.forEach((name) => known.delete(name))
  return known
}

function destinationOf(url, variables) {
  const address = substitutePlaceholders(url, variables)
  const host = hostOf(address)
  if (host !== '' && !host.includes(UNRESOLVED)) return { host, isLocal: isLoopbackHost(host) }
  const [unknown] = placeholderNames(address)
  return { host: unknown === undefined ? url.trim() : `{{${unknown}}}`, isLocal: false }
}

export function dataChangesAway(state, requests, rows = []) {
  const columns = dataColumns(rows)
  const away = requests.flatMap((request) => {
    if (!changesData(request) || request.url.trim() === '') return []
    const { host, isLocal } = destinationOf(request.url, knownVariables(state, request, columns))
    return isLocal ? [] : [{ host, collectionId: collectionIdOf(state.folders, request.folderId) }]
  })
  return { count: away.length, hosts: [...new Set(away.map(({ host }) => host))], collectionIds: [...new Set(away.map(({ collectionId }) => collectionId))] }
}

export function confirmDataChanges(requests, rows) {
  const state = useAppStore.getState()
  const { count, hosts, collectionIds } = dataChangesAway(state, requests, rows)
  const known = acknowledged()
  if (count === 0 || collectionIds.every((id) => known.has(id))) return Promise.resolve(true)
  const hasLeft = watchForLeaving()
  return new Promise((resolve) => {
    state.showConfirm(
      TEXT.changesDataTitle,
      TEXT.changesData(count, requests.length, hosts),
      () => {
        remember(collectionIds)
        resolve(!hasLeft())
      },
      () => resolve(false),
      'destructive',
      TEXT.changesDataConfirm,
    )
  })
}
