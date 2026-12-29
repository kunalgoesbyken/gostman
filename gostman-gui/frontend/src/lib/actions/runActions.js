import { NO_TAG_FILTER, createRunner, requestsToRun } from '../run/runner'
import { confirmProtected } from '../run/protectedGuard'
import { confirmDataChanges } from '../run/dataChangeGuard'
import { environmentsUsed } from '../run/runReport'
import { REPORT_FORMATS } from '../run/runReportFormats'
import { coverageOfRun } from '../run/runCoverage'
import { MODELESS_WINDOWS } from '../shell/dialogWindows'
import { showWindow } from '../shell/windowLayers'
import { environmentForFolder } from '../../store/selectors'
import { onLeaveWorkspace } from '../storage/leaveWorkspace'

export function createRunActions(ctx) {
  const { backend, store } = ctx
  const runner = createRunner(backend, ctx.execute, store)
  let negativeRunner = null
  let running = Promise.resolve()

  const runNegative = async (plan, options) => {
    if (!negativeRunner) negativeRunner = (await import('../run/negativeRun')).createNegativeRunner(ctx.execute)
    return negativeRunner(plan, options)
  }

  function openRunner(folderId) {
    const wasOpen = store().runner.isOpen
    store().openRunner(folderId)
    if (wasOpen) showWindow(MODELESS_WINDOWS.runner.id)
  }

  function closeRunner() {
    runner.stop()
    store().closeRunner()
  }

  ctx.onStart(() => onLeaveWorkspace({
    stop: () => {
      runner.stop()
      return running
    },
    clear: () => store().closeRunner(),
  }))

  const runCoverage = (results) => coverageOfRun(backend, results)

  const downloadRunReport = async (format = 'html') => {
    const run = runner.describeRun()
    if (!run) return undefined
    const { runner: state } = store()
    const environmentOf = (folderId) => environmentForFolder(store(), folderId)?.name
    const usedBy = (result) => store().environments.find((environment) => environment.id === result.environmentId)?.name
    const environment = environmentsUsed(state.results, usedBy) || environmentOf(state.folderId) || ''
    const coverage = await runCoverage(state.results)
    const { file, type, build } = REPORT_FORMATS[format]
    return ctx.files.saveTextFile(file, await build(state.results, run, environment, null, coverage), type)
  }

  const startRun = async (options) => {
    const requests = requestsToRun(store(), options.folderId, options.tagFilter ?? NO_TAG_FILTER)
    if (!(await confirmProtected(requests) && await confirmDataChanges(requests, options.rows))) return
    running = runner.start(options).catch((error) => {
      runner.stop()
      throw error
    })
    await running
  }

  const scheduleRun = (folderId, data) => {
    store().closeRunner()
    ctx.monitors.open({ kind: 'folder', id: folderId, data })
  }

  return { runNegative, openRunner, closeRunner, startRun, stopRun: runner.stop, downloadRunReport, scheduleRun, runCoverage }
}
