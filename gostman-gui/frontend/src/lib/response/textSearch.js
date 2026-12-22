export const MAX_MATCHES = 2000

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function findMatches(text, query) {
  if (query === '' || text === '') return []
  const pattern = new RegExp(escapeRegExp(query), 'gi')
  const matches = []
  let match = pattern.exec(text)
  while (match && matches.length < MAX_MATCHES) {
    matches.push(match.index)
    match = pattern.exec(text)
  }
  return matches
}
