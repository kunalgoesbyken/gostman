import { GIT_TEXT as TEXT } from './gitText'
import { STATUS_ADDED, STATUS_DELETED, changeTitle, hasActiveChange, reviewLines } from './reviewText'

const KINDS = ['request', 'folder', 'environment']
const LINE_SEPARATOR = '; '

function bullet(change) {
  const lines = reviewLines(change).join(LINE_SEPARATOR)
  const isWhole = change.review.status === STATUS_ADDED || change.review.status === STATUS_DELETED
  return `- ${isWhole ? lines : `"${changeTitle(change)}": ${lines}`}`
}

function section(kind, changes) {
  const own = changes.filter((change) => change.review?.kind === kind)
  return own.length > 0 ? ['', TEXT.review.sections[kind], ...own.map(bullet)] : []
}

export function summaryText(changes, { base = '', more = 0 } = {}) {
  if (changes.length === 0) return TEXT.summary.empty
  const active = changes.filter(hasActiveChange)
  const others = changes.filter((change) => !change.review).length
  const lines = [base ? TEXT.summary.titleAgainst(base) : TEXT.summary.title]
  if (active.length > 0) lines.push('', TEXT.summary.scripts, ...active.map((change) => `- ${changeTitle(change)}`))
  KINDS.forEach((kind) => lines.push(...section(kind, changes)))
  if (others > 0) lines.push('', TEXT.summary.other(others))
  if (more > 0) lines.push(TEXT.summary.more(more))
  lines.push('', TEXT.summary.hidden)
  return lines.join('\n')
}
