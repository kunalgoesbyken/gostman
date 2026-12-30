import english from '../../../../../locales/en/requestBar.json'
import { messages } from '../i18n/core'

const text = messages('requestBar', english, (t) => {
  const placeholders = (prefix) => [t(`${prefix}.full`), t(`${prefix}.medium`), t(`${prefix}.short`)]

  return {
    requestBar: {
      desktopOnly: (protocol) => t('requestBar.desktopOnly', { protocol }),
      get urlPlaceholders() {
        return placeholders('requestBar.urlPlaceholders')
      },
      get methodPlaceholders() {
        return { GRPC: placeholders('requestBar.methodPlaceholders.grpc'), MCP: placeholders('requestBar.methodPlaceholders.mcp'), TCP: placeholders('requestBar.methodPlaceholders.tcp'), UDP: placeholders('requestBar.methodPlaceholders.udp'), NATS: placeholders('requestBar.methodPlaceholders.nats') }
      },
    },
  }
})

export const REQUEST_BAR_TEXT = text.requestBar
export const CURL_FILES_TEXT = text.curlFiles
