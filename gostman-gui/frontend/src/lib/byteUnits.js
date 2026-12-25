export const KILOBYTE = 1024
export const MEGABYTE = KILOBYTE * KILOBYTE
export const GIGABYTE = MEGABYTE * KILOBYTE

export const utf8ByteLength = (text) => new TextEncoder().encode(text).length

const SCALES = [
  { below: KILOBYTE, divisor: 1, digits: 0, key: 'bytes', unit: 'B' },
  { below: MEGABYTE, divisor: KILOBYTE, digits: 1, key: 'kilobytes', unit: 'KB' },
  { below: GIGABYTE, divisor: MEGABYTE, digits: 2, key: 'megabytes', unit: 'MB' },
  { below: Infinity, divisor: GIGABYTE, digits: 1, key: 'gigabytes', unit: 'GB' },
]

export const byteScale = (bytes) => SCALES.find(({ below }) => bytes < below)

export function plainBytes(bytes) {
  const { divisor, digits, unit } = byteScale(bytes)
  return `${digits === 0 ? bytes : (bytes / divisor).toFixed(digits)} ${unit}`
}
