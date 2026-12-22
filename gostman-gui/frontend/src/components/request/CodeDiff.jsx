import { useEffect, useMemo, useRef } from 'react'
import { EditorState } from '@codemirror/state'
import { MergeView } from '@codemirror/merge'
import { useEditorConfig } from './CodeEditor'
import { VirtualList } from '../ui/VirtualList'
import { usePreferences } from '../../lib/appearance/preferences'
import { baseExtensions, phraseExtension } from '../../lib/request/codeEditor'
import { GIT_TEXT } from '../../lib/git/gitText'
import { unifiedLines } from '../../lib/response/lineDiff'
import { LARGE_BODY_CHARS } from '../../lib/response/largeText'
import { cn } from '../../lib/utils'

const LINE_HEIGHT_PX = 20
const LINE_CHARS = 1000

const LINE_TONES = {
  '+': 'bg-success/10 text-success',
  '-': 'bg-destructive/10 text-destructive',
  '@': 'bg-muted text-muted-foreground',
}

const isLarge = (original, modified) => original.length > LARGE_BODY_CHARS || modified.length > LARGE_BODY_CHARS

const renderLine = ({ key, marker, text }) => (
  <div key={key} style={{ height: LINE_HEIGHT_PX }} className={cn('truncate whitespace-pre px-3', LINE_TONES[marker])}>{text.slice(0, LINE_CHARS)}</div>
)

function LineDiff({ original, modified }) {
  const { editorFontSize } = usePreferences()
  const lines = useMemo(() => unifiedLines(original, modified).map((line, key) => ({ ...line, key })), [original, modified])
  if (lines.length === 0) return <p className="px-3 py-2 text-xs text-muted-foreground">{GIT_TEXT.noTextChanges}</p>
  return <VirtualList role="region" aria-label={GIT_TEXT.diffLabel} dir="ltr" items={lines} rowHeight={LINE_HEIGHT_PX} renderRow={renderLine} className="h-full py-1 font-mono leading-5" style={{ fontSize: editorFontSize }} />
}

function MergeDiff({ original, modified, language }) {
  const hostRef = useRef(null)
  const { editorFontSize } = usePreferences()
  const config = useEditorConfig(language, false)

  useEffect(() => {
    const extensions = [baseExtensions, phraseExtension(), config, EditorState.readOnly.of(true)]
    const view = new MergeView({
      parent: hostRef.current,
      a: { doc: original, extensions },
      b: { doc: modified, extensions },
    })
    return () => view.destroy()
  }, [original, modified, config])

  return <div ref={hostRef} dir="ltr" className="h-full [&>.cm-mergeView]:h-full" style={{ fontSize: editorFontSize }} />
}

export function CodeDiff({ original, modified, language }) {
  if (isLarge(original, modified)) return <LineDiff original={original} modified={modified} />
  return <MergeDiff original={original} modified={modified} language={language} />
}
