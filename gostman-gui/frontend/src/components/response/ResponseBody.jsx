import { memo, useState, useMemo, useEffect, useCallback } from 'react'
import { JsonView, darkStyles } from 'react-json-view-lite'
import { ChevronsDownUp, ChevronsUpDown, Download, FileDigit, FileText, FileWarning, FileX, Pin, Scissors, ShieldCheck } from "lucide-react"
import { BinaryViews } from "./BinaryViews"
import { TextBody } from "../request/TextBody"
import { FORMAT_NAMES, formatForContentType, isFormat } from "../../lib/binary/formats"
import { FORMAT_FAILED, FORMAT_WORKING } from "../../hooks/useOffThreadJson"
import { Button, IconButton } from "../ui/button"
import { EmptyState } from "../ui/emptyState"
import { Notice } from "../ui/panel"
import { Select } from "../ui/select"
import { formatBytes } from "../../lib/byteSize"
import { trimmedTree } from "../../lib/json/jsonTree"
import { DEPTH_SETTINGS, depthLabel, depthOfSetting, settingOfDepth } from "../../lib/json/jsonDepth"
import { isExpandedIn, noteToggle } from "../../lib/json/jsonTreeView"
import { AUTO_DECODE_BYTES } from "../../lib/binary/limits"
import { PREVIEW_TEXT, RESPONSE_TEXT } from "../../lib/response/responseText"
import { previewDocument } from "../../lib/response/visualizeFrame"
import { BODY_KINDS, TEXT_KINDS, bodyBytes, dataUrl, isScriptableImage, mimeType } from "../../lib/response/response"
import { LINK_BUTTON } from "../ui/interactive"

const MEDIA_KINDS = [BODY_KINDS.IMAGE, BODY_KINDS.PDF, BODY_KINDS.AUDIO, BODY_KINDS.VIDEO]

const JSON_STYLE = {
  ...darkStyles,
  container: 'font-mono text-xs leading-relaxed whitespace-pre-wrap',
  label: 'me-1.5 text-syntax-key',
  clickableLabel: 'me-1.5 cursor-pointer text-syntax-key',
  stringValue: 'text-syntax-string',
  numberValue: 'text-syntax-number',
  booleanValue: 'text-syntax-boolean',
  nullValue: 'text-syntax-null',
  undefinedValue: 'text-syntax-null',
  otherValue: 'text-foreground',
  collapseIcon: `${darkStyles.collapseIcon} !text-foreground`,
  expandIcon: `${darkStyles.expandIcon} !text-foreground`,
  collapsedContent: `${darkStyles.collapsedContent} !text-foreground`,
  punctuation: `${darkStyles.punctuation} !font-normal !text-muted-foreground`,
}

function binaryViews(response) {
  const named = formatForContentType(response.contentType)
  const preferred = response.size <= AUTO_DECODE_BYTES ? named : null
  const others = FORMAT_NAMES.filter((name) => name !== preferred)
  return preferred ? [preferred, 'info', 'hex', ...others] : ['info', 'hex', ...others]
}

function textViews(kind, isText, isPretty) {
  if (isPretty) return ['pretty', 'raw']
  if (kind === BODY_KINDS.HTML) return ['raw', 'preview']
  if (TEXT_KINDS.includes(kind)) return ['raw']
  if (!MEDIA_KINDS.includes(kind)) return []
  return isText ? ['preview', 'raw'] : ['preview']
}

export function viewsFor(kind, isText, isPretty, response) {
  if (kind === BODY_KINDS.EMPTY) return []
  if (kind === BODY_KINDS.UNDECODABLE) return ['info', 'raw', 'hex']
  if (kind === BODY_KINDS.BINARY) return binaryViews(response)
  return [...textViews(kind, isText, isPretty), 'hex']
}

export const isTextView = (view) => view === 'pretty' || view === 'raw' || isFormat(view)

function useObjectUrl(response) {
  const [url, setUrl] = useState(null)

  useEffect(() => {
    if (isScriptableImage(response)) {
      setUrl(dataUrl(response))
      return undefined
    }
    const objectUrl = URL.createObjectURL(new Blob([bodyBytes(response)], { type: mimeType(response) }))
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [response])

  return url
}

function BinaryBody({ response, onSave }) {
  return (
    <EmptyState
      icon={FileDigit}
      title={RESPONSE_TEXT.binaryTitle(formatBytes(response.size))}
      description={RESPONSE_TEXT.binaryDescription(mimeType(response))}
      action={onSave && <Button size="sm" variant="outline" onClick={onSave}><Download />{RESPONSE_TEXT.saveToFile}</Button>}
    />
  )
}

function UndecodableBody({ onChooseView }) {
  return (
    <EmptyState
      icon={FileWarning}
      title={RESPONSE_TEXT.undecodableTitle}
      description={RESPONSE_TEXT.undecodableDescription}
      action={(
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => onChooseView('raw')}>{RESPONSE_TEXT.views.raw}</Button>
          <Button size="sm" variant="outline" onClick={() => onChooseView('hex')}>{RESPONSE_TEXT.views.hex}</Button>
        </div>
      )}
    />
  )
}

export function LargeBodyNotice({ size, canFormat, formatted, onFormat }) {
  const isWorking = formatted.status === FORMAT_WORKING
  return (
    <Notice tone={formatted.status === FORMAT_FAILED ? 'warning' : undefined} icon={FileText}>
      {formatted.error || RESPONSE_TEXT.largeBody(size)}{' '}
      {canFormat && (
        <button type="button" className={LINK_BUTTON} disabled={isWorking} onClick={onFormat}>
          {isWorking ? RESPONSE_TEXT.formatting : RESPONSE_TEXT.formatAnyway}
        </button>
      )}
    </Notice>
  )
}

function MediaElement({ kind, url, onError }) {
  if (kind === BODY_KINDS.IMAGE) {
    return <img src={url} alt={RESPONSE_TEXT.bodyLabel} onError={onError} className="max-h-full max-w-full rounded border border-border object-contain" />
  }
  if (kind === BODY_KINDS.AUDIO) {
    return <audio src={url} controls onError={onError} className="w-full max-w-xl" />
  }
  if (kind === BODY_KINDS.VIDEO) {
    return <video src={url} controls onError={onError} className="max-h-full max-w-full rounded" />
  }
  return <embed src={url} type="application/pdf" className="h-full w-full" />
}

function MediaPreview({ response, kind }) {
  const url = useObjectUrl(response)
  const [failed, setFailed] = useState(false)
  const handleError = useCallback(() => setFailed(true), [])

  if (failed) return <BinaryBody response={response} />
  if (!url) return null

  return (
    <div className={kind === BODY_KINDS.PDF ? "h-full" : "flex h-full items-center justify-center p-3"}>
      <MediaElement kind={kind} url={url} onError={handleError} />
    </div>
  )
}

function PrettyBody({ json, formatted, filtered, highlight, epoch }) {
  if (formatted !== null) return <TextBody text={filtered ? filtered.text : formatted} highlight={highlight} />
  const data = filtered ? filtered.value : json
  if (highlight) return <TextBody text={JSON.stringify(data, null, 2)} highlight={highlight} />
  if (data === null || typeof data !== 'object' || !epoch) return <TextBody text={JSON.stringify(data, null, 2)} />
  return <JsonTree data={data} epoch={epoch} />
}

export function TreeControls({ depth, isRemembered, isOpenedBeyond, canExpandMore, collapseTo, onChoose, onExpandAll, onRemember }) {
  const current = settingOfDepth(depth)
  return (
    <div className="ms-auto flex items-center gap-1">
      <IconButton
        label={isOpenedBeyond ? RESPONSE_TEXT.tree.collapseTo(collapseTo) : RESPONSE_TEXT.tree.expandAll}
        icon={isOpenedBeyond ? ChevronsDownUp : ChevronsUpDown}
        disabled={!isOpenedBeyond && !canExpandMore}
        onClick={isOpenedBeyond ? () => onChoose(collapseTo) : onExpandAll}
      />
      <Select aria-label={RESPONSE_TEXT.tree.depth} value={current} notifyReselect onChange={(event) => onChoose(depthOfSetting(event.target.value))} className="w-28">
        {DEPTH_SETTINGS.map((setting) => <option key={setting} value={setting}>{depthLabel(setting)}</option>)}
      </Select>
      {onRemember && (
        <IconButton
          label={isRemembered ? RESPONSE_TEXT.tree.remembered : RESPONSE_TEXT.tree.remember}
          icon={Pin}
          disabled={isRemembered}
          onClick={onRemember}
        />
      )}
    </div>
  )
}

const JsonTree = memo(function JsonTree({ data, epoch }) {
  const { value, omitted, paths } = trimmedTree(data)
  const shouldExpandNode = useCallback((level, node) => isExpandedIn(epoch, paths.get(node), level), [epoch, paths])
  const beforeExpandChange = useCallback(({ level, value: node, newExpandValue }) => {
    noteToggle(epoch, paths.get(node), level, newExpandValue)
    return true
  }, [epoch, paths])
  return (
    <>
      {omitted > 0 && (
        <Notice tone="warning" icon={Scissors}>
          {RESPONSE_TEXT.treeTrimmed(omitted)}
        </Notice>
      )}
      <div dir="ltr" className="p-3">
        <JsonView key={epoch.id} data={value} shouldExpandNode={shouldExpandNode} beforeExpandChange={beforeExpandChange} style={JSON_STYLE} />
      </div>
    </>
  )
})

function HtmlPreview({ response }) {
  const [loadedFor, setLoadedFor] = useState(null)
  const remote = loadedFor === response
  const srcDoc = useMemo(() => previewDocument(response.body, { remote, url: response.url }), [response, remote])
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Notice icon={ShieldCheck}>
        {remote ? PREVIEW_TEXT.loaded : PREVIEW_TEXT.blocked}
        <button type="button" onClick={() => setLoadedFor(remote ? null : response)} className="ms-2 font-medium underline">
          {remote ? PREVIEW_TEXT.block : PREVIEW_TEXT.load}
        </button>
      </Notice>
      <iframe srcDoc={srcDoc} title={RESPONSE_TEXT.previewTitle} sandbox="" referrerPolicy="no-referrer" className="block min-h-0 w-full flex-1 border-none bg-white" />
    </div>
  )
}

export function ResponseBody({ response, kind, view, json, xml, formatted, filtered, highlight, binary, epoch, onSave, onChooseView }) {
  if (kind === BODY_KINDS.EMPTY) {
    return (
      <EmptyState
        icon={FileX}
        title={RESPONSE_TEXT.emptyTitle}
        description={RESPONSE_TEXT.emptyDescription(response.status)}
      />
    )
  }
  if (view === 'hex' || isFormat(view)) return <BinaryViews response={response} view={view} binary={binary} highlight={highlight} />
  if (kind === BODY_KINDS.UNDECODABLE && view !== 'raw') return <UndecodableBody onChooseView={onChooseView} />
  if (kind === BODY_KINDS.BINARY) return <BinaryBody response={response} onSave={onSave} />
  if (view === 'pretty' && xml !== null) return <TextBody text={xml} highlight={highlight} />
  if (view === 'pretty') return <PrettyBody json={json} formatted={formatted} filtered={filtered} highlight={highlight} epoch={epoch} />
  if (view === 'raw') return <TextBody text={filtered ? filtered.text : response.body} highlight={highlight} />
  if (kind === BODY_KINDS.HTML) return <HtmlPreview response={response} />
  return <MediaPreview response={response} kind={kind} />
}
