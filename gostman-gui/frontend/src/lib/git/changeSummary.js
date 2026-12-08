import { GIT_TEXT as TEXT } from './gitText'
import { KIND_COMMENT, STATUS_ADDED, STATUS_DELETED, changeTitle, hasActiveChange, reviewLines } from './reviewText'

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

const REMOVABLE_EVENTS = ['comment', 'reply']

function tallyOf(review) {
  if (review.status === STATUS_ADDED) return review.event
  if (review.status === STATUS_DELETED) return REMOVABLE_EVENTS.includes(review.event) ? 'removed' : null
  return 'edited'
}

function commentLines(changes) {
  const byName = new Map()
  for (const { review } of changes) {
    if (review?.kind !== KIND_COMMENT) continue
    const name = review.name || TEXT.review.unnamedTarget
    const tally = tallyOf(review)
    if (tally) byName.set(name, { ...byName.get(name), [tally]: (byName.get(name)?.[tally] ?? 0) + 1 })
  }
  const lines = []
  for (const [name, tally] of byName) {
    if (tally.comment) lines.push(TEXT.summary.commentsAdded({ count: tally.comment, name }))
    if (tally.reply) lines.push(TEXT.summary.repliesAdded({ count: tally.reply, name }))
    if (tally.resolve) lines.push(TEXT.summary.threadsResolved({ count: tally.resolve, name }))
    if (tally.reopen) lines.push(TEXT.summary.threadsReopened({ count: tally.reopen, name }))
    if (tally.edited) lines.push(TEXT.summary.commentsEdited({ count: tally.edited, name }))
    if (tally.removed) lines.push(TEXT.summary.commentsRemoved({ count: tally.removed, name }))
  }
  return lines.length > 0 ? ['', TEXT.review.sections[KIND_COMMENT], ...lines.map((line) => `- ${line}`)] : []
}

export function summaryText(changes, { base = '', more = 0 } = {}) {
  if (changes.length === 0) return TEXT.summary.empty
  const active = changes.filter(hasActiveChange)
  const others = changes.filter((change) => !change.review).length
  const lines = [base ? TEXT.summary.titleAgainst(base) : TEXT.summary.title]
  if (active.length > 0) lines.push('', TEXT.summary.scripts, ...active.map((change) => `- ${changeTitle(change)}`))
  KINDS.forEach((kind) => lines.push(...section(kind, changes)))
  lines.push(...commentLines(changes))
  if (others > 0) lines.push('', TEXT.summary.other(others))
  if (more > 0) lines.push(TEXT.summary.more(more))
  lines.push('', TEXT.summary.hidden)
  return lines.join('\n')
}
