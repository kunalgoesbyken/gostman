import english from '../../../../../locales/en/monitors.json'
import { messages } from '../i18n/core'
import { formatList } from '../i18n/format'

const text = messages('monitors', english, (t) => ({
  monitors: {
    needsAnswer: (names) => t('monitors.needsAnswer', { names: formatList(names) }),
  },
}))

export const MONITORS_TEXT = text.monitors
