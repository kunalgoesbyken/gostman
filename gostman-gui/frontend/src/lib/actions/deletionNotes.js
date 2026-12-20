import { linksTo } from '../request/links'
import { LINK_TEXT } from '../tree/treeText'

export const joinedNotes = (...notes) => notes.filter(Boolean).join(' ')

export function linkNote(store, ids) {
  const deleting = new Set(ids)
  const count = linksTo(store().requests, ids).filter((link) => !deleting.has(link.id)).length
  return count > 0 ? LINK_TEXT.deleteNote(count) : ''
}
