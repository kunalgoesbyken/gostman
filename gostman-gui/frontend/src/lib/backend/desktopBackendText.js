import english from '../../../../../locales/en/desktopBackend.json'
import { messages } from '../i18n/core'

const text = messages('desktopBackend', english, (t) => ({
  desktopBackend: {
    bodyUnavailable: (status) => t('desktopBackend.bodyUnavailable', { status }),
  },
}))

export const DESKTOP_BACKEND_TEXT = text.desktopBackend
