import { CONDITIONS_TEXT as TEXT } from './conditionsText'
import { conditionsName, conditionsSummary } from './conditions'
import { formatMs } from '../response/timeline'

export const isSimulated = (response) => Boolean(response?.simulated?.preset)

export const simulationName = (simulated) => conditionsName(simulated.preset)

export function simulationTitle(simulated) {
  const summary = conditionsSummary(simulated)
  if (simulated.offline || simulated.dropped) return TEXT.markerFailedTitle(summary)
  return TEXT.markerTitle(summary, formatMs(simulated.addedMs))
}

export const simulationFacts = (simulated) => [
  simulated.addedMs > 0 && TEXT.timelineAdded(formatMs(simulated.addedMs)),
  simulated.offline && TEXT.timelineOffline,
  simulated.dropped && TEXT.drops[simulated.dropped],
  simulated.seed > 0 && TEXT.timelineSeed(simulated.seed),
].filter(Boolean)
