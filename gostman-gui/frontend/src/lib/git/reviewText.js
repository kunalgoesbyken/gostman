import { GIT_TEXT as TEXT } from './gitText'
import { formatList } from '../i18n/format'

export const STATUS_ADDED = 'added'
export const STATUS_DELETED = 'deleted'
export const STATUS_CONFLICT = 'conflict'
export const KIND_COMMENT = 'comment'

const MAX_NAMES = 8

const labelOf = (key) => TEXT.fields[key] ?? key
const dirOf = (path) => path.slice(0, path.lastIndexOf('/') + 1)

function namesOf(names) {
  const shown = names.slice(0, MAX_NAMES)
  const rest = names.length - shown.length
  return formatList(rest > 0 ? [...shown, TEXT.review.moreNames(rest)] : shown)
}

function placeLine(change) {
  if (!change.origPath || change.origPath === change.path) return null
  return dirOf(change.origPath) === dirOf(change.path) ? TEXT.review.fileRenamed(change.origPath) : TEXT.review.moved(change.origPath)
}

function rowsLine(note) {
  const changes = [
    note.added?.length && TEXT.review.rowsAdded(namesOf(note.added)),
    note.removed?.length && TEXT.review.rowsRemoved(namesOf(note.removed)),
    note.changed?.length && TEXT.review.rowsEdited(namesOf(note.changed)),
  ].filter(Boolean)
  return changes.length > 0 ? TEXT.review.rowsLine({ field: labelOf(note.key), changes: formatList(changes) }) : TEXT.review.fieldChanged(labelOf(note.key))
}

function valueLine(note) {
  const field = labelOf(note.key)
  if (note.before && note.after) return TEXT.review.valueChanged({ field, before: note.before, after: note.after })
  if (note.after) return TEXT.review.valueSet({ field, value: note.after })
  if (note.before) return TEXT.review.valueWas({ field, value: note.before })
  return TEXT.review.fieldChanged(field)
}

function noteLine(note) {
  if (note.key === 'name' && note.before && note.after) return TEXT.review.renamed({ before: note.before, after: note.after })
  if (note.added || note.removed || note.changed) return rowsLine(note)
  return valueLine(note)
}

function commentLine(review) {
  const name = review.name || TEXT.review.unnamedTarget
  if (review.status === STATUS_ADDED) return TEXT.review.commentAdded[review.event]({ name })
  if (review.status === STATUS_DELETED) return TEXT.review.commentRemoved[review.event]({ name })
  return TEXT.review.commentEdited({ name })
}

export function reviewLines(change) {
  const review = change?.review
  if (!review) return []
  if (review.status === STATUS_CONFLICT) return [TEXT.review.conflict]
  if (review.kind === KIND_COMMENT) return [commentLine(review)]
  const kind = TEXT.review.kinds[review.kind] ?? review.kind
  const lines = [placeLine(change)]
  if (review.status === STATUS_ADDED) lines.push(TEXT.review.added({ kind, name: review.name }))
  if (review.status === STATUS_DELETED) lines.push(TEXT.review.deleted({ kind, name: review.name }))
  lines.push(...review.fields.map(noteLine))
  const shown = lines.filter(Boolean)
  return shown.length > 0 ? shown : [TEXT.review.formattingOnly]
}

export const hasActiveChange = (change) => Boolean(change?.review?.active)

export const changeTitle = (change) => change.review?.name || change.path
