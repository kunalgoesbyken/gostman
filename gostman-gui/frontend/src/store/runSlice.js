import { addConsoleGroup } from '../lib/response/consoleLog'
import { withLightOldBodies } from '../lib/run/runBodies'

const CLOSED_RUNNER = { isOpen: false, folderId: '', isRunning: false, planned: 0, results: [], openings: 0, starts: 0 }

const keepsRunner = (runner, folderId) => runner.isOpen && (runner.isRunning || folderId === undefined)

export const createRunSlice = (set) => ({
  runExclusions: {},
  runner: CLOSED_RUNNER,
  consoleGroups: [],

  openRunner: (folderId) => set((state) => (keepsRunner(state.runner, folderId) ? state : { runner: { ...CLOSED_RUNNER, isOpen: true, folderId: folderId ?? '', openings: state.runner.openings + 1 } })),
  closeRunner: () => set({ runner: CLOSED_RUNNER }),
  setRunExclusions: (folderId, ids) => set((state) => ({ runExclusions: { ...state.runExclusions, [folderId]: ids } })),
  startRun: (planned) => set((state) => ({ runner: { ...state.runner, isRunning: true, planned, results: [], starts: state.runner.starts + 1 } })),
  addRunResults: (batch) => set((state) => ({
    runner: { ...state.runner, results: withLightOldBodies([...state.runner.results, ...batch], state.runner.results.length) },
  })),
  finishRun: () => set((state) => ({ runner: { ...state.runner, isRunning: false } })),
  appendConsole: (group) => set((state) => ({ consoleGroups: addConsoleGroup(state.consoleGroups, group) })),
  clearConsole: () => set({ consoleGroups: [] }),
})
