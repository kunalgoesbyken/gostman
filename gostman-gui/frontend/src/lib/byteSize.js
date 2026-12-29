import { formatNumber } from './i18n/format'
import { SIZE_TEXT } from './sizeText'
import { byteScale } from './byteUnits'

const fractionDigits = (digits) => ({ minimumFractionDigits: digits, maximumFractionDigits: digits })

const exactBytes = (bytes) => SIZE_TEXT.bytes({ value: formatNumber(bytes) })

export function formatBytes(bytes, { trimsZeros = false } = {}) {
  const { divisor, digits, key } = byteScale(bytes)
  const options = trimsZeros ? { maximumFractionDigits: digits } : digits === 0 ? undefined : fractionDigits(digits)
  return SIZE_TEXT[key]({ value: formatNumber(bytes / divisor, options) })
}

export function formatSizeAndLimit(size, limit) {
  const shown = [formatBytes(size), formatBytes(limit)]
  return shown[0] === shown[1] ? [exactBytes(size), exactBytes(limit)] : shown
}
