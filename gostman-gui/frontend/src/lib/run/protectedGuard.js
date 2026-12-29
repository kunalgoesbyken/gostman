import { isProtectedEnvironment } from '../variables/environmentChain'
import { ENVIRONMENT_TEXT as TEXT } from '../variables/environmentText'
import { watchForLeaving } from '../storage/leaveWorkspace'
import { workspacePathOf } from '../storage/workspacePath'
import { environmentFor, useAppStore } from '../../store/appStore'

const approved = new Set()
let asking = null

const store = () => useAppStore.getState()

const approvalKey = (environmentId) => JSON.stringify([workspacePathOf(store()), environmentId])

export function protectedFor(state, requests) {
  const found = new Map()
  for (const request of requests) {
    const environment = environmentFor(state, request)
    if (environment && isProtectedEnvironment(state.environments, environment, state.folders)) found.set(environment.id, environment)
  }
  return [...found.values()]
}

export const unapprovedFor = (state, requests) => protectedFor(state, requests).filter((environment) => !approved.has(approvalKey(environment.id)))

export const approveProtected = (environments) => environments.forEach((environment) => approved.add(approvalKey(environment.id)))

export const forgetApproval = (environmentId) => approved.delete(approvalKey(environmentId))

export function confirmProtected(requests) {
  const waiting = unapprovedFor(store(), requests)
  if (waiting.length === 0) return Promise.resolve(true)
  const key = waiting.map((environment) => environment.id).join('\n')
  const hasLeft = watchForLeaving()
  if (asking) return key === asking.key ? asking.answer : asking.answer.then(() => !hasLeft() && confirmProtected(requests))
  const names = waiting.map((environment) => environment.name)
  const answer = new Promise((resolve) => {
    const settle = (allowed, remember) => {
      asking = null
      const isAllowed = allowed && !hasLeft()
      if (isAllowed && remember) approveProtected(waiting)
      resolve(isAllowed)
    }
    store().showConfirm(
      TEXT.sendTitle(names),
      TEXT.sendMessage(names),
      () => settle(true, false),
      () => settle(false, false),
      'destructive',
      TEXT.sendConfirm,
      { text: TEXT.sendAndSkip, run: () => settle(true, true) },
    )
  })
  asking = { key, answer }
  return answer
}
