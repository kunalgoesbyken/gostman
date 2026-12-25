import { Lexer, Source, TokenKind } from 'graphql'
import { ROOT_TRAIL, intoMember, memberLabel } from './secretTrail'

const QUOTE_LENGTH = 1
const BLOCK_QUOTE_LENGTH = 3

const frame = (trail, key, keyed, list) => ({ trail, key, keyed, list })

function readTokens(source) {
  const lexer = new Lexer(new Source(source))
  const tokens = []
  try {
    for (let token = lexer.advance(); token.kind !== TokenKind.EOF; token = lexer.advance()) tokens.push({ kind: token.kind, start: token.start, end: token.end })
  } catch {
    return null
  }
  return tokens
}

export function redactGraphqlText(source, secretOf) {
  const tokens = readTokens(source)
  if (tokens === null) return { text: source, ok: false }
  const frames = [frame(ROOT_TRAIL, '', false, false)]
  let rewritten = ''
  let copied = 0
  let previous = null
  tokens.forEach((token, index) => {
    const top = frames[frames.length - 1]
    if (token.kind === TokenKind.NAME) {
      if (top.keyed && tokens[index + 1]?.kind === TokenKind.COLON) top.key = source.slice(token.start, token.end)
    } else if (token.kind === TokenKind.PAREN_L) frames.push(frame(ROOT_TRAIL, '', true, false))
    else if (token.kind === TokenKind.BRACE_L) {
      const isValue = previous === TokenKind.COLON || previous === TokenKind.EQUALS || top.list
      frames.push(isValue ? frame(intoMember(top.trail, top.key), '', true, false) : frame(ROOT_TRAIL, '', false, false))
    } else if (token.kind === TokenKind.BRACKET_L) frames.push(frame(top.trail, top.key, false, true))
    else if ([TokenKind.PAREN_R, TokenKind.BRACE_R, TokenKind.BRACKET_R].includes(token.kind)) {
      if (frames.length > 1) frames.pop()
    } else if (token.kind === TokenKind.STRING || token.kind === TokenKind.BLOCK_STRING) {
      const quote = token.kind === TokenKind.BLOCK_STRING ? BLOCK_QUOTE_LENGTH : QUOTE_LENGTH
      const start = token.start + quote
      const end = token.end - quote
      const value = source.slice(start, end)
      const label = top.key === '' ? null : memberLabel(top.trail, top.key, value, false)
      const replaced = label === null ? value : secretOf(label, value)
      if (replaced !== value) {
        rewritten += source.slice(copied, start) + replaced
        copied = end
      }
    }
    previous = token.kind
  })
  return { text: copied === 0 ? source : rewritten + source.slice(copied), ok: true }
}
