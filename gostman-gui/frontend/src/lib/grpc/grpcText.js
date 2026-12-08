import english from '../../../../../locales/en/grpc.json'
import { messages } from '../i18n/core'
import { formatList, formatNumber } from '../i18n/format'

const text = messages('grpc', english, (t) => ({
  grpc: {
    methodPlaceholder: 'package.Service/Method',
    tooLarge: (name, size, limit) => t('grpc.tooLarge', { name, size, limit }),
    replaced: (names) => t('grpc.replaced', { count: names.length, names: formatList(names) }),
  },
  grpcStream: {
    opened: (method, seconds) => t('grpcStream.opened', { method, seconds: formatNumber(seconds) }),
    messageNumber: (number) => t('grpcStream.messageNumber', { number: formatNumber(number) }),
    finished: (status) => t('grpcStream.finished', { status }),
    finishedWith: (status, message) => t('grpcStream.finishedWith', { status, message }),
    timeLimit: (seconds) => t('grpcStream.timeLimit', { seconds: formatNumber(seconds) }),
    messageLimit: (count) => t('grpcStream.messageLimit', { count }),
    couldNotOpen: (message) => t('grpcStream.couldNotOpen', { message }),
    messageCount: (count) => t('grpcStream.messageCount', { count }),
  },
}))

export const GRPC_TEXT = text.grpc

export const GRPC_STREAM_TEXT = text.grpcStream
