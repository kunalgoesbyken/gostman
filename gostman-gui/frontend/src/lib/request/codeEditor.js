import { EditorState, StateEffect } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, hoverTooltip, keymap, tooltips } from '@codemirror/view'
import { HighlightStyle, indentUnit, syntaxHighlighting, syntaxTree } from '@codemirror/language'
import { indentWithTab } from '@codemirror/commands'
import { lintGutter, linter } from '@codemirror/lint'
import { json, jsonLanguage } from '@codemirror/lang-json'
import { xml, xmlLanguage } from '@codemirror/lang-xml'
import { tags } from '@lezer/highlight'
import { basicSetup } from 'codemirror'
import { findJsonProblem, formatJson, lineAndColumn } from '../json/jsonFormat'
import { findJsonCommentSpans } from '../json/jsonc'
import { findXmlProblem, formatXml } from './soap'
import { CLOSING_REFERENCE, SECRET_TINT, describeReference, findReferences, referenceAtCaret, referenceLook, suggestNames } from '../variables/variables'
import { CODE_EDITOR_TEXT } from './codeEditorText'
import { LARGE_BODY_CHARS } from '../response/largeText'
import { mountVariableCard } from '../../components/variables/VariableCard'

const FONT_FAMILY = 'var(--font-mono)'
const FONT_FEATURES = '"calt" 0, "liga" 0'
const INDENT = '  '

const token = (name, alpha) => (alpha === undefined ? `hsl(var(--${name}))` : `hsl(var(--${name}) / ${alpha})`)

const lintRange = (name) => ({ backgroundImage: 'none', textDecoration: `underline wavy ${token(name)}`, textUnderlineOffset: '3px' })

const theme = EditorView.theme({
  '&': { height: '100%', color: token('foreground'), backgroundColor: token('background') },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: FONT_FAMILY, fontFeatureSettings: FONT_FEATURES, lineHeight: '1.6' },
  '.cm-content': { caretColor: token('primary') },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: token('primary') },
  '.cm-selectionBackground, .cm-content ::selection': { backgroundColor: token('primary', 0.22) },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground': { backgroundColor: token('primary', 0.3) },
  '.cm-activeLine': { backgroundColor: token('foreground', 0.035) },
  '.cm-gutters': { backgroundColor: token('background'), color: token('muted-foreground'), border: 'none' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: token('primary') },
  '.cm-foldPlaceholder': { backgroundColor: token('accent'), color: token('muted-foreground'), border: 'none' },
  '.cm-selectionMatch': { backgroundColor: token('primary', 0.12) },
  '.cm-searchMatch': { backgroundColor: token('warning', 0.25) },
  '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: token('primary', 0.3) },
  '&.cm-focused .cm-matchingBracket': { backgroundColor: token('primary', 0.2), outline: 'none' },
  '&.cm-focused .cm-nonmatchingBracket': { backgroundColor: token('destructive', 0.2) },
  '.cm-tooltip': {
    backgroundColor: token('card'),
    color: token('card-foreground'),
    border: `1px solid ${token('border')}`,
    borderRadius: 'var(--radius)',
    fontFamily: FONT_FAMILY,
    fontFeatureSettings: FONT_FEATURES,
    fontSize: '0.75rem',
    overflow: 'hidden',
  },
  '.cm-tooltip-hover': { padding: '4px 8px', maxWidth: '20rem', overflowWrap: 'anywhere' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': { fontFamily: FONT_FAMILY, maxHeight: '12rem' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': { padding: '4px 8px' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': { backgroundColor: token('accent'), color: token('accent-foreground') },
  '.cm-completionDetail': { color: token('muted-foreground'), fontStyle: 'normal', marginLeft: '12px' },
  '.cm-completionMatchedText': { textDecoration: 'none', color: token('primary') },
  '.cm-panels': { backgroundColor: token('card'), color: token('foreground') },
  '.cm-panels.cm-panels-top': { borderBottom: `1px solid ${token('border')}` },
  '.cm-panels.cm-panels-bottom': { borderTop: `1px solid ${token('border')}` },
  '.cm-panel.cm-search': { fontSize: '0.75rem' },
  '.cm-textfield': {
    backgroundColor: token('background'),
    color: token('foreground'),
    border: `1px solid ${token('border')}`,
    borderRadius: 'var(--radius)',
    fontSize: '0.75rem',
  },
  '.cm-button': {
    backgroundColor: token('accent'),
    backgroundImage: 'none',
    color: token('accent-foreground'),
    border: `1px solid ${token('border')}`,
    borderRadius: 'var(--radius)',
    fontSize: '0.75rem',
  },
  '.cm-cursorLayer .cm-fat-cursor': { background: token('primary', 0.5) },
  '&:not(.cm-focused) .cm-cursorLayer .cm-fat-cursor': { background: 'none', outline: `solid 1px ${token('primary')}` },
  '.cm-vim-mode': { padding: '0 10px', color: token('muted-foreground'), fontSize: '0.75rem', lineHeight: '1.6' },
  '.cm-vim-panel': { fontFamily: FONT_FAMILY },
  '.cm-vim-panel input': { color: token('foreground') },
  '.cm-specialChar': { color: token('destructive') },
  '.cm-snippetField': { backgroundColor: token('accent') },
  '.cm-lintRange-error': lintRange('destructive'),
  '.cm-lintRange-warning': lintRange('warning'),
  '.cm-lintRange-info, .cm-lintRange-hint': lintRange('muted-foreground'),
  '.cm-lintPoint:after': { borderBottomColor: token('destructive') },
  '.cm-lintPoint-warning:after': { borderBottomColor: token('warning') },
  '.cm-lintPoint-info:after, .cm-lintPoint-hint:after': { borderBottomColor: token('muted-foreground') },
  '.cm-lintRange-active': { backgroundColor: token('warning', 0.15) },
  '.cm-diagnostic-error': { borderLeftColor: token('destructive') },
  '.cm-diagnostic-warning': { borderLeftColor: token('warning') },
  '.cm-diagnostic-info, .cm-diagnostic-hint': { borderLeftColor: token('muted-foreground') },
  '.cm-panel.cm-panel-lint ul [aria-selected]': { backgroundColor: token('accent'), color: token('accent-foreground') },
  '.cm-mergeView &': { height: 'auto' },
  '&.cm-merge-a .cm-changedLine, .cm-deletedChunk': { backgroundColor: token('destructive', 0.1) },
  '&.cm-merge-b .cm-changedLine, .cm-insertedLine': { backgroundColor: token('success', 0.1) },
  '&.cm-merge-a .cm-changedText, .cm-deletedChunk .cm-deletedText': { background: token('destructive', 0.3) },
  '&.cm-merge-b .cm-changedText': { background: token('success', 0.3) },
  '&.cm-merge-a .cm-changedLineGutter, .cm-deletedLineGutter': { background: token('destructive') },
  '&.cm-merge-b .cm-changedLineGutter': { background: token('success') },
  '.cm-line .gm-json-comment, .cm-line .gm-json-comment *': { color: token('muted-foreground'), fontStyle: 'italic' },
})

const highlightStyle = HighlightStyle.define([
  { tag: [tags.propertyName, tags.keyword, tags.tagName], color: token('syntax-key') },
  { tag: [tags.string, tags.special(tags.string), tags.attributeValue], color: token('syntax-string') },
  { tag: tags.number, color: token('syntax-number') },
  { tag: [tags.bool, tags.typeName, tags.className, tags.attributeName], color: token('syntax-boolean') },
  { tag: tags.null, color: token('syntax-null') },
  { tag: [tags.bracket, tags.separator, tags.angleBracket], color: token('syntax-punctuation') },
  { tag: tags.comment, color: token('muted-foreground'), fontStyle: 'italic' },
  { tag: tags.invalid, color: token('destructive') },
])

export const baseExtensions = [
  basicSetup,
  keymap.of([indentWithTab]),
  EditorState.tabSize.of(INDENT.length),
  indentUnit.of(INDENT),
  theme,
  syntaxHighlighting(highlightStyle),
  tooltips({ parent: document.body }),
]

const LIBRARY_PHRASES = {
  'Fold line': 'foldLine',
  'Unfold line': 'unfoldLine',
  'Folded lines': 'foldedLines',
  'Unfolded lines': 'unfoldedLines',
  'folded code': 'foldedCode',
  unfold: 'unfold',
  Completions: 'completions',
  'Control character': 'controlCharacter',
  Diagnostics: 'diagnostics',
  'No diagnostics': 'noDiagnostics',
  'Go to line': 'goToLine',
  go: 'go',
  close: 'close',
  Find: 'find',
  Replace: 'replace',
  all: 'all',
  'by word': 'byWord',
  'match case': 'matchCase',
  next: 'next',
  previous: 'previous',
  regexp: 'regexp',
  'replace all': 'replaceAll',
  'current match': 'currentMatch',
  'on line': 'onLine',
  to: 'to',
  'Selection deleted': 'selectionDeleted',
  'replaced $ matches': 'replacedMatches',
  'replaced match on line $': 'replacedMatchOnLine',
  '$ unchanged lines': 'unchangedLines',
  Accept: 'accept',
  Reject: 'reject',
  'Revert this chunk': 'revertChunk',
}

const LIBRARY_ARGUMENT = '$'

const libraryPhrase = (key) => {
  const phrase = CODE_EDITOR_TEXT.phrases[key]
  return typeof phrase === 'function' ? phrase({ count: LIBRARY_ARGUMENT, line: LIBRARY_ARGUMENT }) : phrase
}

export const phraseExtension = () => EditorState.phrases.of(
  Object.fromEntries(Object.entries(LIBRARY_PHRASES).map(([english, key]) => [english, libraryPhrase(key)])),
)

const isTooLargeToLint = (view) => view.state.doc.length > LARGE_BODY_CHARS

function syntaxErrors(view) {
  if (isTooLargeToLint(view)) return []
  const diagnostics = []
  syntaxTree(view.state).iterate({
    enter: (node) => {
      if (node.type.isError) diagnostics.push({ from: node.from, to: node.to, severity: 'error', message: CODE_EDITOR_TEXT.syntaxError })
    },
  })
  return diagnostics
}

function jsonErrorsWith(options) {
  return (view) => {
    if (isTooLargeToLint(view)) return []
    const text = view.state.doc.toString()
    const problem = text.trim() ? findJsonProblem(text, options) : null
    if (!problem) return []
    const to = Math.min(problem.offset + 1, text.length)
    return [{ from: problem.offset, to, severity: 'error', message: problem.message }]
  }
}

const jsonErrors = jsonErrorsWith()
const jsoncErrors = jsonErrorsWith({ comments: true })

const jsonComments = jsonLanguage.data.of({
  commentTokens: { line: '//', block: { open: '/*', close: '*/' } },
})

const jsonCommentMark = Decoration.mark({ class: 'gm-json-comment' })

function jsonCommentDecorations(view) {
  if (isTooLargeToLint(view)) return Decoration.none
  const spans = findJsonCommentSpans(view.state.doc.toString())
  return Decoration.set(spans.map(({ from, to }) => jsonCommentMark.range(from, to)))
}

const highlightJsonComments = ViewPlugin.define(
  (view) => ({
    decorations: jsonCommentDecorations(view),
    update(update) {
      if (update.docChanged) this.decorations = jsonCommentDecorations(update.view)
    },
  }),
  { decorations: (plugin) => plugin.decorations },
)

function xmlErrors(view) {
  if (isTooLargeToLint(view)) return []
  const text = view.state.doc.toString()
  const message = text.trim() ? findXmlProblem(text) : null
  if (!message) return []
  const offset = xmlProblemOffset(text, message) ?? 0
  return [{ from: offset, to: Math.min(offset + 1, text.length), severity: 'error', message }]
}

const LANGUAGES = {
  json: () => [json(), linter(jsonErrors)],
  jsonc: () => [json(), jsonComments, highlightJsonComments, linter(jsoncErrors)],
  xml: () => [xml(), linter(xmlErrors)],
}

const LAZY_LANGUAGES = {
  yaml: async () => (await import('@codemirror/lang-yaml')).yaml(),
  html: async () => (await import('@codemirror/lang-html')).html(),
  javascript: async () => [(await import('@codemirror/lang-javascript')).javascript(), linter(syntaxErrors)],
}

const loadedLanguages = new Map()

export const isLazyLanguage = (language) => Object.hasOwn(LAZY_LANGUAGES, language)

export async function loadLanguage(language) {
  if (!loadedLanguages.has(language)) loadedLanguages.set(language, await LAZY_LANGUAGES[language]())
  return loadedLanguages.get(language)
}

export const loadVim = async () => (await import('./vimMode')).vimExtension

export const languageExtension = (language) => LANGUAGES[language]?.() ?? loadedLanguages.get(language) ?? []

const XML_PROBLEM_NODES = new Set(['MismatchedCloseTag', 'MissingCloseTag'])

const BROWSER_LINE = /line (\d+)/i

function reportedLineOffset(text, message) {
  const line = Number(BROWSER_LINE.exec(message)?.[1])
  if (!line) return null
  let offset = 0
  for (let at = 1; at < line; at++) {
    const next = text.indexOf('\n', offset)
    if (next === -1) return null
    offset = next + 1
  }
  return offset
}

function parsedProblemOffset(text) {
  let offset = null
  xmlLanguage.parser.parse(text).iterate({
    enter: (node) => {
      if (offset !== null) return false
      if (node.type.isError || XML_PROBLEM_NODES.has(node.name)) offset = node.from
      return undefined
    },
  })
  return offset
}

const xmlProblemOffset = (text, message) => parsedProblemOffset(text) ?? reportedLineOffset(text, message)

function xmlResult(text) {
  const result = formatXml(text)
  if (!result.error) return result
  const offset = xmlProblemOffset(text, result.error)
  return { error: offset === null ? { message: result.error } : { message: result.error, offset, line: lineAndColumn(text, offset).line } }
}

const FORMATTERS = { json: formatJson, jsonc: (text) => formatJson(text, { comments: true }), xml: xmlResult }

export const canFormat = (language) => Object.hasOwn(FORMATTERS, language)

export function revealOffset(view, offset) {
  const position = Math.min(offset, view.state.doc.length)
  view.dispatch({ selection: { anchor: position }, effects: EditorView.scrollIntoView(position, { y: 'center' }) })
  view.focus()
}

export function formatDocument(view, language) {
  const text = view.state.doc.toString()
  if (!text.trim()) return { text }
  const result = FORMATTERS[language](text)
  if (result.error?.offset !== undefined) revealOffset(view, result.error.offset)
  if (result.text !== undefined && result.text !== text) {
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: result.text }, userEvent: 'input.format', scrollIntoView: true })
  }
  return result
}

export const formatKeymap = (run) => keymap.of([{ key: 'Shift-Alt-f', preventDefault: true, run }])

const diagnosticsChanged = StateEffect.define()

const isDiagnosticsChange = (update) => update.transactions.some((transaction) => transaction.effects.some((effect) => effect.is(diagnosticsChanged)))

export const diagnosticsExtension = (read) => [
  linter((view) => {
    const { text, items } = read()
    return view.state.doc.toString() === text ? items : []
  }, { delay: 0, needsRefresh: isDiagnosticsChange }),
  lintGutter(),
]

export const refreshDiagnostics = (view) => view.dispatch({ effects: diagnosticsChanged.of(null) })

export const wrapExtension = (wrapLines) => (wrapLines ? EditorView.lineWrapping : [])

function variableMark(name, variables) {
  const look = referenceLook(name, variables)
  const tint = look.tint ? { style: `${SECRET_TINT}: ${look.tint}` } : {}
  return Decoration.mark({ class: `${look.className} gm-var-code`, attributes: { ...look.attributes, ...tint } })
}

const variableDecorations = (view, variables) => Decoration.set(
  view.visibleRanges.flatMap(({ from, to }) => findReferences(view.state.doc.sliceString(from, to))
    .map((ref) => variableMark(ref.name, variables).range(from + ref.start, from + ref.end))),
)

const highlightVariables = (variables) => ViewPlugin.define(
  (view) => ({
    decorations: variableDecorations(view, variables),
    update(update) {
      if (update.docChanged || update.viewportChanged) this.decorations = variableDecorations(update.view, variables)
    },
  }),
  { decorations: (plugin) => plugin.decorations },
)

const describeVariables = (variables) => hoverTooltip((view, pos) => {
  const line = view.state.doc.lineAt(pos)
  const offset = pos - line.from
  const found = findReferences(line.text).find((ref) => offset >= ref.start && offset <= ref.end)
  if (!found) return null
  return {
    pos: line.from + found.start,
    end: line.from + found.end,
    create: () => mountVariableCard(describeReference(found.name, variables)),
  }
})

const completeVariables = (variables, options) => (context) => {
  const line = context.state.doc.lineAt(context.pos)
  const caret = context.pos - line.from
  const open = referenceAtCaret(line.text, caret, context.explicit)
  if (!open) return null
  const closing = CLOSING_REFERENCE.exec(line.text.slice(caret))
  return {
    from: line.from + open.start,
    to: context.pos + (closing ? closing[0].length : 0),
    filter: false,
    options: suggestNames(variables, open.query, { ...options, explicit: context.explicit }).map((name) => ({
      label: name,
      apply: `{{${name}}}`,
      detail: describeReference(name, variables).shown,
      type: 'variable',
    })),
  }
}

export function variableExtension(variables, options) {
  const completion = [{ autocomplete: completeVariables(variables, options) }]
  return [
    highlightVariables(variables),
    describeVariables(variables),
    EditorState.languageData.of(() => completion),
  ]
}
