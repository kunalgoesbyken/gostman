import { useMemo } from 'react'
import { BODY_KINDS, TEXT_KINDS, bodyKind, linesOf, looksLikeJson, parseJsonBody, textBody } from '../../lib/response/response'
import { LARGE_BODY_CHARS } from '../../lib/response/largeText'
import { formatXml } from '../../lib/request/soap'

export function useBodyText(shown, selectedKind) {
  const hasResult = Boolean(shown && !shown.error)
  const detectedKind = useMemo(() => (hasResult ? bodyKind(shown) : BODY_KINDS.EMPTY), [hasResult, shown])
  const rawText = detectedKind === BODY_KINDS.UNDECODABLE ? shown.body : textBody(shown)
  const canViewAs = TEXT_KINDS.includes(detectedKind)
  const kind = canViewAs && selectedKind ? selectedKind : detectedKind
  const lines = useMemo(() => (hasResult && kind === BODY_KINDS.JSON ? linesOf(shown) : null), [hasResult, kind, shown])
  const text = lines ? lines.text : rawText
  const isLarge = canViewAs && kind !== BODY_KINDS.HTML && text.length > LARGE_BODY_CHARS
  const canFormat = isLarge && looksLikeJson(text)
  const json = useMemo(() => (kind === BODY_KINDS.JSON && !isLarge ? parseJsonBody(text) : null), [kind, isLarge, text])
  const xml = useMemo(() => (kind === BODY_KINDS.XML && !isLarge ? formatXml(text).text ?? null : null), [kind, isLarge, text])
  return { hasResult, canViewAs, kind, lines, text, rawText, isLarge, canFormat, json, xml }
}
