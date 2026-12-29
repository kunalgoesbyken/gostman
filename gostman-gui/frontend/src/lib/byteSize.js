import { formatNumber } from './i18n/format'
import { SIZE_TEXT } from './sizeText'
import { byteScale } from './byteUnits'

const fractionDigits = (digits) => ({ minimumFractionDigits: digits, maximumFractionDigits: digits })

const exactBytes = (bytes) => SIZE_TEXT.bytes({ value: formatNumber(bytes) })

export function formatBytes(bytes) {
  const { divisor, digits, key } = byteScale(bytes)
  return SIZE_TEXT[key]({ value: formatNumber(bytes / divisor, digits === 0 ? undefined : fractionDigits(digits)) })
}

export function formatSizeAndLimit(size, limit) {
  const shown = [formatBytes(size), formatBytes(limit)]
  return shown[0] === shown[1] ? [exactBytes(size), exactBytes(limit)] : shown
}
