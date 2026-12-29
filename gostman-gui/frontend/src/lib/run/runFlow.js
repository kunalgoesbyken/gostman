import { FLOW_END, FLOW_NEXT, FLOW_STOP } from '../scripting/flow'
import { MAX_FLOW_STEPS } from '../scripting/limits'
import { FLOW_SCRIPT_TEXT } from '../flows/flowsText'

const ENDLESS_JUMPS = (name, target, sent, planned) => FLOW_SCRIPT_TEXT.endlessJumps(name, target, sent, planned, MAX_FLOW_STEPS)
const NOT_PARALLEL = (target) => FLOW_SCRIPT_TEXT.notParallel(target)
const UNKNOWN = (target) => FLOW_SCRIPT_TEXT.unknown(target)

const passedByJump = (name, target) => FLOW_SCRIPT_TEXT.passedByJump(name, target)
const passedByStop = (name) => FLOW_SCRIPT_TEXT.passedByStop(name)
const passedByEnd = (name, iteration) => FLOW_SCRIPT_TEXT.passedByEnd(name, iteration)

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
    if (!matches(target)(request)) return halt(NOT_PARALLEL(target))
    queue.unshift(request)
    return ''
  }
  const follow = (flow, request) => {
    const { name } = request
    sent += 1
    if (flow.action === FLOW_STOP) {
      pass(queue, passedByStop(name))
      return halt('')
    }
    if (flow.action === FLOW_END) {
      pass(queue, passedByEnd(name, iteration))
      queue.length = 0
      return ''
    }
    if (flow.action !== FLOW_NEXT) return ''
    if (sent >= requests.length + MAX_FLOW_STEPS) return halt(ENDLESS_JUMPS(name, flow.target, sent, requests.length))
    if (isParallel) return repeat(flow.target, request)
    const position = requests.findIndex(matches(flow.target))
    if (position < 0) return halt(UNKNOWN(flow.target))
    const next = requests.slice(position)
    pass(queue.filter((request) => !next.includes(request)), passedByJump(name, flow.target))
    queue.splice(0, queue.length, ...next)
    return ''
  }
  return { follow, passedOver }
}
