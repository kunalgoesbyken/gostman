import { create } from 'zustand'
import { isGrpcRequest } from '../grpc/grpc'
import { withInheritance } from '../request/inheritance'
import { DEFAULT_LOAD, LOAD_LIMITS } from './loadTestLimits'
import { LOAD_TEST_TEXT } from './loadTestText'
import { isMcpRequest } from '../mcp/mcp'
import { isSocketAddress } from '../realtime/socketSessions'
import { isStreamRequest } from '../realtime/sse'
import { selectActiveTab, selectActiveVariables, useAppStore } from '../../store/appStore'
import { MODELESS_WINDOWS } from '../shell/dialogWindows'
import { showWindow } from '../shell/windowLayers'
import { messageOf } from '../response/responseError'
import { confirmProtected } from './protectedGuard'
import { SECOND_MS } from '../time'
import { onLeaveWorkspace } from '../storage/leaveWorkspace'

const INITIAL_STATE = {
  isOpen: false,
  isRunning: false,
  request: null,
  variables: '',
  blocked: '',
  concurrency: DEFAULT_LOAD.concurrency,
  durationSeconds: DEFAULT_LOAD.durationSeconds,
  rateLimit: 0,
  stages: '',
  thresholds: '',
  progress: null,
  report: null,
  failure: '',
}

export const useLoadTestStore = create(() => INITIAL_STATE)

const state = () => useLoadTestStore.getState()
const patch = (changes) => useLoadTestStore.setState(changes)

const toBoundedCount = (text, highest) => {
  const count = Math.trunc(Number(text))
  if (!Number.isFinite(count) || count < 0) return 0
  return Math.min(count, highest)
}

export const isLoadTestable = (request) => !isGrpcRequest(request) && !isMcpRequest(request)

function unsupportedReason(request, variables) {
  if (!request.url.trim()) return LOAD_TEST_TEXT.noUrl
  const isOtherProtocol = !isLoadTestable(request) || isStreamRequest(request) || isSocketAddress(request.url, variables)
  return isOtherProtocol ? LOAD_TEST_TEXT.unsupported : ''
}

const splitThresholds = (text) => text.split(',').map((entry) => entry.trim()).filter(Boolean)

const toConfig = ({ concurrency, durationSeconds, rateLimit, stages, thresholds }) => ({
  concurrency,
  durationMs: durationSeconds * SECOND_MS,
  requests: 0,
  ratePerSecond: rateLimit,
  rampMs: 0,
  failureStatus: 0,
  stages: stages.trim(),
  thresholds: splitThresholds(thresholds),
})

export function createLoadTestActions(backend) {
  const runner = backend.loadTest
  let running = Promise.resolve()

  async function run() {
    const { request, variables } = state()
    if (!(await confirmProtected([request]))) return
    patch({ isRunning: true, progress: null, report: null, failure: '' })
    const stopListening = runner.onProgress((progress) => patch({ progress }))
    try {
      patch({ report: await runner.run(request, variables, toConfig(state())) })
    } catch (error) {
      patch({ failure: messageOf(error) })
    } finally {
      stopListening()
      patch({ isRunning: false })
    }
  }

  const start = () => {
    running = run()
    return running
  }

  function open() {
    if (state().isRunning) return showWindow(MODELESS_WINDOWS.loadTest.id)
    const wasOpen = state().isOpen
    const appState = useAppStore.getState()
    const request = withInheritance(appState, selectActiveTab(appState).request)
    const variables = selectActiveVariables(appState)
    patch({ ...INITIAL_STATE, isOpen: true, request, variables, blocked: unsupportedReason(request, variables) })
    if (wasOpen) showWindow(MODELESS_WINDOWS.loadTest.id)
  }

  function stop() {
    runner.stop()
  }

  function close() {
    if (state().isRunning) stop()
    patch({ isOpen: false })
  }

  const watch = () => onLeaveWorkspace({
    stop: () => {
      if (state().isRunning) stop()
      return running
    },
    clear: () => patch(INITIAL_STATE),
  })

  return {
    isAvailable: Boolean(runner),
    watch,
    open,
    close,
    start,
    stop,
    setConcurrency: (text) => patch({ concurrency: toBoundedCount(text, LOAD_LIMITS.concurrency) }),
    setDuration: (text) => patch({ durationSeconds: toBoundedCount(text, LOAD_LIMITS.durationSeconds) }),
    setRateLimit: (text) => patch({ rateLimit: toBoundedCount(text, Number.MAX_SAFE_INTEGER) }),
    setStages: (stages) => patch({ stages }),
    setThresholds: (thresholds) => patch({ thresholds }),
  }
}
