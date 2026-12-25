import { FORMAT_NAMES, formatForContentType, isFormat } from "../binary/formats"
import { AUTO_DECODE_BYTES } from "../binary/limits"
import { BODY_KINDS, TEXT_KINDS } from "./response"

const MEDIA_KINDS = [BODY_KINDS.IMAGE, BODY_KINDS.PDF, BODY_KINDS.AUDIO, BODY_KINDS.VIDEO]

function binaryViews(response) {
  const named = formatForContentType(response.contentType)
  const preferred = response.size <= AUTO_DECODE_BYTES ? named : null
  const others = FORMAT_NAMES.filter((name) => name !== preferred)
  return preferred ? [preferred, 'info', 'hex', ...others] : ['info', 'hex', ...others]
}

function textViews(kind, isText, isPretty, hasTable) {
  if (isPretty) return hasTable ? ['pretty', 'table', 'raw'] : ['pretty', 'raw']
  if (hasTable) return ['raw', 'table']
  if (kind === BODY_KINDS.HTML) return ['raw', 'preview']
  if (TEXT_KINDS.includes(kind)) return ['raw']
  if (!MEDIA_KINDS.includes(kind)) return []
  return isText ? ['preview', 'raw'] : ['preview']
}

export function viewsFor(kind, isText, isPretty, response, hasTable) {
  if (kind === BODY_KINDS.EMPTY) return []
  if (kind === BODY_KINDS.UNDECODABLE) return ['info', 'raw', 'hex']
  if (kind === BODY_KINDS.BINARY) return binaryViews(response)
  return [...textViews(kind, isText, isPretty, hasTable), 'hex']
}

export const isTextView = (view) => view === 'pretty' || view === 'raw' || isFormat(view)

export function copyTextOf({ view, binary, rawText }, filtered) {
  if (isFormat(view)) return binary.text ?? ''
  return filtered ? filtered.text : rawText
}

export function searchTextOf({ view, binaryText, rawText, xml, formattedText, json }, filtered) {
  if (filtered) return filtered.text
  if (isFormat(view)) return binaryText ?? ''
  if (view === 'pretty') return xml ?? formattedText ?? JSON.stringify(json, null, 2)
  return rawText
}
