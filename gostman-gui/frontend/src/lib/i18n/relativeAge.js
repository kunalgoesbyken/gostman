import { formatRelativeTime } from './format'
import { DAY_MS, HOUR_MS, MINUTE_MS } from '../time'

const UNITS = [
  { unit: 'year', ms: 365 * DAY_MS },
  { unit: 'month', ms: 30 * DAY_MS },
  { unit: 'day', ms: DAY_MS },
  { unit: 'hour', ms: HOUR_MS },
  { unit: 'minute', ms: MINUTE_MS },
]
const NOW_UNIT = 'second'

export function relativeAge(iso, now = Date.now()) {
  const moment = new Date(iso).getTime()
  if (Number.isNaN(moment)) return ''
  const elapsed = Math.max(0, now - moment)
  const match = UNITS.find(({ ms }) => elapsed >= ms)
  if (!match) return formatRelativeTime(0, NOW_UNIT)
  return formatRelativeTime(-Math.floor(elapsed / match.ms), match.unit)
}
