import { ROOT_ID } from '../tree/collectionTree'
import { CONDITIONS_CUSTOM, isConditionsSet, normalizeNetworkConditions } from '../conditions/conditions'
import { powershellQuote, shellQuote } from '../codegen/shellWords'

const EXPORT_FILE = 'gostman-export.json'
const ASCII_DELETE = 127
const FIRST_PRINTABLE = 32

const SHELL_POSIX = 'posix'
const SHELL_POWERSHELL = 'powershell'

const QUOTES = { [SHELL_POSIX]: shellQuote, [SHELL_POWERSHELL]: powershellQuote }

const BACKSLASH = '\\'
const DOUBLE_QUOTE = '"'

const isPastable = (text) => !text.includes(DOUBLE_QUOTE) && !text.endsWith(BACKSLASH) && [...text].every((character) => {
  const code = character.charCodeAt(0)
  return code >= FIRST_PRINTABLE && code !== ASCII_DELETE
})

const CUSTOM_FLAGS = [['latencyMs', 'latency'], ['downKbps', 'down'], ['upKbps', 'up'], ['dropRate', 'drop-rate']]

function conditionFlags(conditions) {
  const chosen = normalizeNetworkConditions(conditions)
  if (!isConditionsSet(chosen)) return []
  if (chosen.preset !== CONDITIONS_CUSTOM) return [`--network=${chosen.preset}`]
  const given = CUSTOM_FLAGS.filter(([field]) => chosen[field] > 0).map(([field, flag]) => `--${flag}=${chosen[field]}`)
  return given.length > 0 ? given : [`--network=${chosen.preset}`]
}

const commandFor = (quote, { folderName, dataName, iterations, parallel, conditions, format }) => {
  const parts = ['gostman run', quote(EXPORT_FILE)]
  if (folderName !== ROOT_ID) parts.push(`--folder=${quote(folderName)}`)
  if (dataName) parts.push(`--data=${quote(dataName)}`)
  if (iterations > 0) parts.push(`--iterations=${iterations}`)
  if (parallel > 1) parts.push(`--parallel=${parallel}`)
  parts.push(...conditionFlags(conditions))
  parts.push(`--reporter=${format}`)
  return parts.join(' ')
}

export function runCommandLines(run) {
  if (![run.folderName, run.dataName].every(isPastable)) return null
  return Object.entries(QUOTES).map(([shell, quote]) => ({ shell, command: commandFor(quote, run) }))
}
