import english from '../../../../../locales/en/cookies.json'
import { messages } from '../i18n/core'
import { RESPONSE_TEXT } from '../response/responseText'

const text = messages('cookies', english, (t) => ({
  cookies: {
    get title() {
      return RESPONSE_TEXT.tabs.cookies
    },
    get columns() {
      return {
        ...RESPONSE_TEXT.columns,
        send: t('cookies.sendHeader'),
        sameSite: t('cookies.sameSite'),
      }
    },
    get session() {
      return RESPONSE_TEXT.sessionCookie
    },
  },
}))

export const COOKIES_TEXT = text.cookies
