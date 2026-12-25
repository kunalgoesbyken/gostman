import { FLOW_END, FLOW_NEXT, FLOW_STOP } from '../scripting/flow'
import { MAX_FLOW_STEPS } from '../scripting/limits'
import { RUNNER_TEXT } from './runnerText'

const matches = (target) => (request) => request.name === target || request.id === target

export function createFlowFollower(run, requests, queue, { isParallel, iteration }) {
  let sent = 0
  const passedOver = new Map()
  const pass = (dropped, reason) => dropped.forEach((request) => passedOver.has(request) || passedOver.set(request, reason))
  const halt = (problem) => {
    run.isHalted = true
    return problem
  }
  const repeat = (target, request) => {
    if (!matches(target)(request)) return halt(RUNNER_TEXT.flow.notParallel({ target }))
    queue.unshift(request)
    return ''
  }
  const follow = (flow, request) => {
    const { name } = request
    sent += 1
    if (flow.action === FLOW_STOP) {
      pass(queue, RUNNER_TEXT.flow.skippedStop({ name }))
      return halt('')
    }
    if (flow.action === FLOW_END) {
      pass(queue, iteration > 0 ? RUNNER_TEXT.flow.skippedEnd({ name, iteration }) : RUNNER_TEXT.flow.skippedStop({ name }))
      queue.length = 0
      return ''
    }
    if (flow.action !== FLOW_NEXT) return ''
    if (sent >= requests.length + MAX_FLOW_STEPS) return halt(RUNNER_TEXT.flow.endless({ name, target: flow.target, sent, planned: requests.length, limit: MAX_FLOW_STEPS }))
    if (isParallel) return repeat(flow.target, request)
    const position = requests.findIndex(matches(flow.target))
    if (position < 0) return halt(RUNNER_TEXT.flow.unknown({ target: flow.target }))
    const next = requests.slice(position)
    pass(queue.filter((request) => !next.includes(request)), RUNNER_TEXT.flow.skippedJump({ name, target: flow.target }))
    queue.splice(0, queue.length, ...next)
    return ''
  }
  return { follow, passedOver }
}
