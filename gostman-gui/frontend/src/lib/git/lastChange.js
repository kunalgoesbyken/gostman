import { useEffect } from 'react'
import { create } from 'zustand'
import { useGitStore } from './gitSession'
import { targetKey } from '../comments/commentsSession'
import { createNewestRequest } from '../newestRequest'

const useLastChangeStore = create(() => ({ entries: new Map() }))

const beginners = new Map()
const inflight = new Map()

function beginFetch(key) {
  if (!beginners.has(key)) beginners.set(key, createNewestRequest())
  return beginners.get(key)()
}

function remember(key, entry) {
  useLastChangeStore.setState((state) => ({ entries: new Map(state.entries).set(key, entry) }))
}

async function fetchLastChange(git, kind, id, stamp) {
  const key = targetKey(kind, id)
  if (inflight.get(key) === stamp) return
  inflight.set(key, stamp)
  const isNewest = beginFetch(key)
  let value = null
  try {
    value = await git.lastChange(kind, id)
  } catch {
    value = null
  }
  if (inflight.get(key) === stamp) inflight.delete(key)
  if (isNewest()) remember(key, { stamp, value })
}

export function useLastChange(git, kind, id) {
  const stamp = useGitStore((state) => state.state)
  const entry = useLastChangeStore((state) => state.entries.get(targetKey(kind, id)))
  const isShown = Boolean(git) && Boolean(id) && stamp.isRepo

  useEffect(() => {
    if (isShown && entry?.stamp !== stamp) fetchLastChange(git, kind, id, stamp)
  }, [git, kind, id, stamp, isShown, entry?.stamp])

  return isShown ? entry?.value ?? null : null
}
