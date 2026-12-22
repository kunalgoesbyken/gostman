import { Document, visit } from 'yaml'
import { exportToOpenAPI } from '../data/importExport'

const DUMP_OPTIONS = { indent: 2, lineWidth: 0, aliasDuplicateObjects: false, singleQuote: true, version: '1.1' }

const UNPRINTABLE = /[^\n\x20-\x7e\xa1-\u2027\u202a-\ud7ff\ue000-\ufefe\uff00-\ufffd\u{10000}-\u{10ffff}]/u
const UNESCAPED = /[\x7f-\xa0\u2028\u2029\ufeff\ufffe\uffff]/g
const NAMED_ESCAPES = { '\x85': '\\N', '\xa0': '\\_', '\u2028': '\\L', '\u2029': '\\P' }

function escapeChar(char) {
  const code = char.charCodeAt(0)
  const digits = code.toString(16).toUpperCase()
  return NAMED_ESCAPES[char] ?? (code < 0x100 ? `\\x${digits.padStart(2, '0')}` : `\\u${digits.padStart(4, '0')}`)
}

export function exportToOpenAPIYAML(requests, options = {}) {
  const document = new Document(exportToOpenAPI(requests, options), DUMP_OPTIONS)
  visit(document, {
    Scalar(_, node) {
      if (typeof node.value === 'string' && UNPRINTABLE.test(node.value)) node.type = 'QUOTE_DOUBLE'
    },
  })
  return document.toString(DUMP_OPTIONS).replace(UNESCAPED, escapeChar)
}
