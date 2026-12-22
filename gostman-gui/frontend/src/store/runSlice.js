import { addConsoleGroup } from '../lib/response/consoleLog'
import { withLightOldBodies } from '../lib/run/runBodies'
import { entryOf } from '../lib/run/runCompare'
import { summarize } from '../lib/run/runReport'

const CLOSED_RUNNER = { isOpen: false, folderId: '', isRunning: false, planned: 0, results: [], openings: 0, starts: 0, scope: '', finished: null }
const NO_RUN_HISTORY = { previous: null, latest: null }

const keepsRunner = (runner, folderId) => runner.isOpen && (runner.isRunning || folderId === undefined)

const isComplete = ({ results, planned }) => results.length > 0 && summarize(results, planned).notRun === 0

function finishedRun({ runner, runHistory }) {
  if (!isComplete(runner)) return { runner: { ...runner, isRunning: false } }
  const finished = {}
  const previous = runHistory.latest?.scope === runner.scope ? runHistory.latest : null
  return {
    runner: { ...runner, isRunning: false, finished },
    runHistory: { previous, latest: { scope: runner.scope, finished, requests: runner.results.map((result) => entryOf(result)) } },
  }
}

export const createRunSlice = (set) => ({
  runExclusions: {},
  runner: CLOSED_RUNNER,
  runHistory: NO_RUN_HISTORY,
  consoleGroups: [],

  openRunner: (folderId) => set((state) => (keepsRunner(state.runner, folderId) ? state : { runner: { ...CLOSED_RUNNER, isOpen: true, folderId: folderId ?? '', openings: state.runner.openings + 1 } })),
  closeRunner: () => set({ runner: CLOSED_RUNNER }),
  setRunExclusions: (folderId, ids) => set((state) => ({ runExclusions: { ...state.runExclusions, [folderId]: ids } })),
  startRun: (planned, scope = '') => set((state) => ({ runner: { ...state.runner, isRunning: true, planned, results: [], starts: state.runner.starts + 1, scope, finished: null } })),
  addRunResults: (batch) => set((state) => ({
    runner: { ...state.runner, results: withLightOldBodies([...state.runner.results, ...batch], state.runner.results.length) },
  })),
  finishRun: () => set((state) => finishedRun(state)),
  appendConsole: (group) => set((state) => ({ consoleGroups: addConsoleGroup(state.consoleGroups, group) })),
  clearConsole: () => set({ consoleGroups: [] }),
})
