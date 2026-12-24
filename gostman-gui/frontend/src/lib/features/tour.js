import { create } from 'zustand'

export const TOUR_STEP_IDS = ['send', 'variables', 'tools', 'explore']

export const TOUR_FINISHED = TOUR_STEP_IDS.length

export const TOOLS_STEP = 'tools'

export const SEND_STEP = 'send'

export const tourStepIdsFor = (isBasic, hasSent = false) => TOUR_STEP_IDS.filter((id) => !(isBasic && id === TOOLS_STEP) && !(hasSent && id === SEND_STEP))

export const nextTourStep = (step, isBasic) => {
  const next = step + 1
  return isBasic && TOUR_STEP_IDS[next] === TOOLS_STEP ? next + 1 : next
}

export const shownTourStep = (step, isBasic) => (isBasic && TOUR_STEP_IDS[step] === TOOLS_STEP ? step + 1 : step)

export const useTourStore = create(() => ({ isReplaying: false }))

export const startTourReplay = () => useTourStore.setState({ isReplaying: true })

export const endTourReplay = () => useTourStore.setState({ isReplaying: false })
