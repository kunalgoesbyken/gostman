import { create } from 'zustand'
import { ROOT_ID } from '../tree/collectionTree'
import { MODELESS_WINDOWS } from '../shell/dialogWindows'
import { showWindow } from '../shell/windowLayers'
import { confirmProtected } from './protectedGuard'
import { onLeaveWorkspace } from '../storage/leaveWorkspace'

export const IDLE = 'idle'
export const RUNNING = 'running'
export const DONE = 'done'

const FRESH_RUN = { isConfirmed: false, phase: IDLE, sent: 0, planned: 0, findings: [] }

const INITIAL_STATE = { isOpen: false, folderId: ROOT_ID, ...FRESH_RUN }

export const useNegativeStore = create(() => INITIAL_STATE)

const state = () => useNegativeStore.getState()
const patch = (changes) => useNegativeStore.setState(changes)

export function createNegativeActions(runPlan) {
  let current = null
  let running = Promise.resolve()

  function open(folderId) {
    if (!state().isOpen) return patch({ ...INITIAL_STATE, isOpen: true, folderId: folderId ?? ROOT_ID })
    showWindow(MODELESS_WINDOWS.negative.id)
    if (folderId !== undefined && state().phase !== RUNNING) setScope(folderId)
  }

  function setScope(folderId) {
    patch({ ...FRESH_RUN, folderId })
  }

  async function run(plan, options, planned) {
    if (!(await confirmProtected(plan.map(({ request }) => request)))) return
    const run = { isStopped: false }
    current = run
    patch({ phase: RUNNING, sent: 0, planned, findings: [] })
    try {
      await runPlan(plan, {
        ...options,
        isStopped: () => run.isStopped,
        onSent: (sent) => current === run && patch({ sent }),
        onFinding: (found) => current === run && patch({ findings: [...state().findings, found] }),
      })
    } finally {
      if (current === run) {
        current = null
        patch({ phase: DONE })
      }
    }
  }

  const start = (plan, options, planned) => {
    running = run(plan, options, planned)
    return running
  }

  function stop() {
    if (current) current.isStopped = true
  }

  function close() {
    stop()
    current = null
    patch(INITIAL_STATE)
  }

  const watch = () => onLeaveWorkspace({
    stop: () => {
      stop()
      return running
    },
    clear: () => patch(INITIAL_STATE),
  })

  return {
    watch,
    open,
    close,
    start,
    stop,
    setScope,
    setConfirmed: (isConfirmed) => patch({ isConfirmed }),
  }
}
