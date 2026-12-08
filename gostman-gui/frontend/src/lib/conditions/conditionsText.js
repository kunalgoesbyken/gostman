import english from '../../../../../locales/en/conditions.json'
import { messages } from '../i18n/core'
import { formatNumber } from '../i18n/format'

const text = messages('conditions', english, (t) => ({
  conditions: {
    summary: (latency, down, up, drop) => t('conditions.summary', { latency: formatNumber(latency), down, up, drop: formatNumber(drop) }),
    speed: (value) => t('conditions.speed', { value: formatNumber(value) }),
    marker: (preset) => t('conditions.marker', { preset }),
    markerTitle: (summary, added) => t('conditions.markerTitle', { summary, added }),
    markerFailedTitle: (summary) => t('conditions.markerFailedTitle', { summary }),
    timelineAdded: (added) => t('conditions.timelineAdded', { added }),
    timelineSeed: (seed) => t('conditions.timelineSeed', { seed }),
  },
}))

export const CONDITIONS_TEXT = text.conditions
