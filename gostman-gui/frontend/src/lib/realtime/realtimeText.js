import english from '../../../../../locales/en/realtime.json'
import { messages } from '../i18n/core'

const REFUSALS = {
  1: 'refusedVersion',
  2: 'refusedIdentifier',
  3: 'refusedUnavailable',
  4: 'refusedCredentials',
  5: 'refusedUnauthorized',
}

const ABNORMAL_CLOSE = 1006

const text = messages('realtime', english, (t) => ({
  realtime: {
    browser: {
      describeClose: (code, reason, wasOpen) => {
        const said = t(`realtime.browser.${wasOpen ? 'closed' : 'notConnected'}${reason ? 'WithReason' : ''}`, { code, reason })
        return !wasOpen && code === ABNORMAL_CLOSE ? `${said}. ${t('realtime.browser.notConnectedHint')}` : said
      },
    },
    mqtt: {
      refused: (code) => t(`realtime.mqtt.${REFUSALS[code] ?? 'refusedOther'}`, { code }),
    },
  },
}))

export const REALTIME_TEXT = text.realtime