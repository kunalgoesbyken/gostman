import { BODY_JSON } from '../request/body'
import { trimName } from '../variables/callNames'

function scanCommentEnd(text, start) {
  if (text[start + 1] === '/') {
    let at = start + 2
    while (at < text.length && text[at] !== '\n' && text[at] !== '\r') at += 1
    return { kind: 'line', end: at }
  }
  if (text[start + 1] === '*') {
    let at = start + 2
    while (at + 1 < text.length && !(text[at] === '*' && text[at + 1] === '/')) at += 1
    return { kind: 'block', end: at + 1 < text.length ? at + 2 : text.length }
  }
  return null
}

function advanceStringState(text, at, state) {
  const ch = text[at]
  if (state.inString) {
    if (state.escaped) state.escaped = false
    else if (ch === '\\') state.escaped = true
    else if (ch === '"') state.inString = false
    return true
  }
  if (ch === '"') {
    state.inString = true
    return true
  }
  return false
}

export function findJsonCommentSpans(text) {
  const spans = []
  const state = { inString: false, escaped: false }
  for (let at = 0; at < text.length; at += 1) {
    if (advanceStringState(text, at, state)) continue
    if (text[at] === '/') {
      const hit = scanCommentEnd(text, at)
      if (hit) {
        spans.push({ from: at, to: hit.end })
        at = hit.end - 1
      }
    }
  }
  return spans
}

function skipHorizontalSpace(text, at) {
  while (at < text.length && (text[at] === ' ' || text[at] === '\t')) at += 1
  return at
}

function advancePastLineBreak(text, at) {
  let next = at
  if (text[next] === '\r') next += 1
  if (text[next] === '\n') next += 1
  return next
}

function trimTrailingSpacesOnLine(out, floor) {
  let end = out.length
  while (end > floor && (out[end - 1] === ' ' || out[end - 1] === '\t')) end -= 1
  out.length = end
}

function stripCommentsOnly(text) {
  const out = []
  let lineStart = 0
  let lineHasCode = false
  const state = { inString: false, escaped: false }

  for (let at = 0; at < text.length; at += 1) {
    const ch = text[at]
    if (state.inString || ch === '"') {
      advanceStringState(text, at, state)
      out.push(ch)
      lineHasCode = true
      continue
    }

    if (ch === '/') {
      const hit = scanCommentEnd(text, at)
      if (hit?.kind === 'line') {
        if (!lineHasCode) {
          out.length = lineStart
          at = advancePastLineBreak(text, hit.end) - 1
          continue
        }
        trimTrailingSpacesOnLine(out, lineStart)
        if (hit.end < text.length) {
          const lineEnd = advancePastLineBreak(text, hit.end)
          out.push(text.slice(hit.end, lineEnd))
          lineStart = out.length
          lineHasCode = false
          at = lineEnd - 1
        } else {
          at = hit.end
        }
        continue
      }
      if (hit?.kind === 'block') {
        if (!lineHasCode) {
          const rest = skipHorizontalSpace(text, hit.end)
          if (rest === text.length || text[rest] === '\r' || text[rest] === '\n') {
            out.length = lineStart
            at = advancePastLineBreak(text, rest) - 1
            continue
          }
        }
        at = hit.end - 1
        continue
      }
    }

    out.push(ch)
    if (ch === '\n' || (ch === '\r' && text[at + 1] !== '\n')) {
      lineStart = out.length
      lineHasCode = false
    } else if (ch !== ' ' && ch !== '\t' && ch !== '\r') {
      lineHasCode = true
    }
  }
  return out.join('')
}

function isTrailingComma(text, after) {
  let at = after
  while (at < text.length) {
    const ch = text[at]
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') at += 1
    else return ch === '}' || ch === ']'
  }
  return false
}

function dropTrailingCommas(text) {
  const out = []
  const state = { inString: false, escaped: false }
  for (let at = 0; at < text.length; at += 1) {
    const ch = text[at]
    if (state.inString || ch === '"') {
      advanceStringState(text, at, state)
      out.push(ch)
      continue
    }
    if (ch === ',' && isTrailingComma(text, at + 1)) continue
    out.push(ch)
  }
  return out.join('')
}

export function stripJsonComments(text) {
  if (typeof text !== 'string' || (!text.includes('/') && !text.includes(','))) return text
  const withoutComments = stripCommentsOnly(text)
  if (withoutComments === text) return text
  const stripped = dropTrailingCommas(withoutComments)
  return trimName(stripped) === '' ? '' : stripped
}

export const withoutBodyComments = (request) => (
  request?.bodyType === BODY_JSON ? { ...request, body: stripJsonComments(request.body) } : request
)
