import english from '../../../../../locales/en/proxy.json'
import { messages } from '../i18n/core'

const text = messages('proxy', english, (t) => ({
  proxy: {
    reachable: (time) => t('proxy.reachable', { time }),
    tunnel: (time) => t('proxy.tunnel', { time }),
    marker: (name) => t('proxy.marker', { name }),
    signedIn: (scheme) => t('proxy.signedIn', { scheme }),
  },
}))

export const PROXY_TEXT = text.proxy
