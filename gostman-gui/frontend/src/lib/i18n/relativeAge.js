import { formatRelativeTime } from './format'

const MINUTE_MS = 60 * 1000
const UNITS = [
  { unit: 'year', ms: 365 * 24 * 60 * MINUTE_MS },
  { unit: 'month', ms: 30 * 24 * 60 * MINUTE_MS },
  { unit: 'day', ms: 24 * 60 * MINUTE_MS },
  { unit: 'hour', ms: 60 * MINUTE_MS },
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
