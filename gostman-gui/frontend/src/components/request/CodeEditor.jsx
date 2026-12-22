import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { Annotation, Compartment, EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { useVariableMap } from '../../hooks/useVariableMap'
import { EDITOR_KEYS_VIM, usePreferences } from '../../lib/appearance/preferences'
import { baseExtensions, canFormat, diagnosticsExtension, formatDocument, formatKeymap, isLazyLanguage, languageExtension, loadLanguage, loadVim, phraseExtension, refreshDiagnostics, revealOffset, variableExtension, wrapExtension } from '../../lib/request/codeEditor'
import { ghostText } from '../../lib/request/ghostText'
import { isPlainEdit, registerEditFlush } from '../../lib/request/pendingEdits'
import { LARGE_BODY_CHARS } from '../../lib/response/largeText'
import '../variables/variables.css'

const EDIT_COALESCE_MS = 150

const externalChange = Annotation.define()
const NO_EXTENSION = []

const highlightedLanguage = (language, text) => (text.length > LARGE_BODY_CHARS ? null : language)

const labelExtension = (label) => (label ? EditorView.contentAttributes.of({ 'aria-label': label }) : NO_EXTENSION)

const isUserChange = (update) => update.docChanged && !update.transactions.some((transaction) => transaction.annotation(externalChange))

const keepPlainText = () => {}

const noop = () => {}

function afterNextPaint(task) {
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(task)
  })
  return () => cancelAnimationFrame(frame)
}

function useLanguageExtension(language) {
  const eager = useMemo(() => languageExtension(language), [language])
  const [loaded, setLoaded] = useState(null)

  useEffect(() => {
    if (!isLazyLanguage(language)) return undefined
    let isCurrent = true
    loadLanguage(language).then((extension) => {
      if (isCurrent) setLoaded({ language, extension })
    }, keepPlainText)
    return () => {
      isCurrent = false
    }
  }, [language])

  return loaded?.language === language ? loaded.extension : eager
}

function useVimExtension() {
  const isVim = usePreferences().editorKeys === EDITOR_KEYS_VIM
  const [loaded, setLoaded] = useState(NO_EXTENSION)

  useEffect(() => {
    if (!isVim) return undefined
    let isCurrent = true
    loadVim().then((extension) => {
      if (isCurrent) setLoaded(extension)
    }, keepPlainText)
    return () => {
      isCurrent = false
    }
  }, [isVim])

  return isVim ? loaded : NO_EXTENSION
}

export function useEditorConfig(language, variables, fileReads, formatting = NO_EXTENSION, label = '') {
  const { wrapLines } = usePreferences()
  const variableMap = useVariableMap()
  const highlighting = useLanguageExtension(language)
  const vimKeys = useVimExtension()
  return useMemo(
    () => [highlighting, wrapExtension(wrapLines), variables ? variableExtension(variableMap, { fileReads }) : [], formatting, labelExtension(label), vimKeys],
    [highlighting, wrapLines, variables, fileReads, variableMap, formatting, label, vimKeys],
  )
}

function useCompletion(completer) {
  const completerRef = useRef(completer)
  const isOn = Boolean(completer)

  useEffect(() => {
    completerRef.current = completer
  }, [completer])

  return useMemo(() => (isOn ? ghostText((before, after, signal) => completerRef.current(before, after, signal)) : NO_EXTENSION), [isOn])
}

function useFormatting(language, onFormat) {
  const onFormatRef = useRef(onFormat)
  const isFormattable = Boolean(onFormat) && canFormat(language)

  useEffect(() => {
    onFormatRef.current = onFormat
  }, [onFormat])

  return useMemo(() => {
    const run = (view) => onFormatRef.current?.(formatDocument(view, language))
    const runFromKeys = (view) => {
      run(view)
      return true
    }
    return { run, extension: isFormattable ? formatKeymap(runFromKeys) : NO_EXTENSION }
  }, [language, isFormattable])
}

export const CodeEditor = forwardRef(function CodeEditor(
  { value = '', onChange, onFormat, language = 'json', path, height = '300px', variables = false, fileReads = true, surface, label, completer, extensions = NO_EXTENSION, diagnostics },
  ref,
) {
  const hostRef = useRef(null)
  const viewRef = useRef(null)
  const onChangeRef = useRef(onChange)
  const emittedRef = useRef(value)
  const valueRef = useRef(value)
  const configRef = useRef(null)
  const hasMountedRef = useRef(false)
  const editTimerRef = useRef(0)
  const compartment = useMemo(() => new Compartment(), [])
  const { editorFontSize } = usePreferences()
  const formatting = useFormatting(language, onFormat)
  const completion = useCompletion(completer)
  const diagnosticsRef = useRef(diagnostics)
  const hasDiagnostics = Boolean(diagnostics)
  const lintExtension = useMemo(() => (hasDiagnostics ? diagnosticsExtension(() => diagnosticsRef.current) : NO_EXTENSION), [hasDiagnostics])
  const extras = useMemo(() => [formatting.extension, completion, lintExtension, extensions], [formatting.extension, completion, lintExtension, extensions])
  const config = useEditorConfig(highlightedLanguage(language, value), variables, fileReads, extras, label)

  const flushEdit = useCallback(() => {
    if (editTimerRef.current === 0) return
    clearTimeout(editTimerRef.current)
    editTimerRef.current = 0
    if (!viewRef.current) return
    emittedRef.current = viewRef.current.state.doc.toString()
    onChangeRef.current?.({ target: { value: emittedRef.current } })
  }, [])

  const flushUnlessTyping = useCallback((event) => {
    if (!isPlainEdit(event)) flushEdit()
  }, [flushEdit])

  useEffect(() => registerEditFlush(flushEdit), [flushEdit])

  useImperativeHandle(ref, () => ({
    format: () => viewRef.current && formatting.run(viewRef.current),
    reveal: (offset) => viewRef.current && revealOffset(viewRef.current, offset),
  }), [formatting])

  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  useEffect(() => {
    diagnosticsRef.current = diagnostics
    if (viewRef.current && diagnostics) refreshDiagnostics(viewRef.current)
  }, [diagnostics])

  useEffect(() => {
    valueRef.current = value
    configRef.current = config
  })

  useEffect(() => {
    let view = null
    const create = () => {
      emittedRef.current = valueRef.current
      view = new EditorView({
        parent: hostRef.current,
        state: EditorState.create({
          doc: valueRef.current,
          extensions: [
            baseExtensions,
            phraseExtension(),
            compartment.of(configRef.current),
            EditorView.updateListener.of((update) => {
              if (!isUserChange(update) || editTimerRef.current !== 0) return
              editTimerRef.current = setTimeout(flushEdit, EDIT_COALESCE_MS)
            }),
          ],
        }),
      })
      viewRef.current = view
    }
    let cancel = noop
    if (hasMountedRef.current) create()
    else cancel = afterNextPaint(create)
    hasMountedRef.current = true
    return () => {
      cancel()
      flushEdit()
      viewRef.current = null
      view?.destroy()
    }
  }, [path, compartment, flushEdit])

  useEffect(() => {
    viewRef.current?.dispatch({ effects: compartment.reconfigure(config) })
  }, [compartment, config])

  useEffect(() => {
    const view = viewRef.current
    if (!view || value === emittedRef.current) return
    clearTimeout(editTimerRef.current)
    editTimerRef.current = 0
    emittedRef.current = value
    if (view.state.doc.toString() === value) return
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value }, annotations: externalChange.of(true) })
  }, [value])

  return <div ref={hostRef} dir="ltr" data-surface={surface} onKeyDown={flushUnlessTyping} className="overflow-hidden" style={{ height, fontSize: editorFontSize }} />
})
