import { Suspense, useMemo, useRef, useState } from "react"
import { FilePlus, FolderPlus } from "lucide-react"
import { Button } from "../ui/button"
import { InfoTip } from "../ui/infoTip"
import { Input } from "../ui/input"
import { Notice, Panel, STACKED_TOOLBAR, SectionLabel, Toolbar, ToolbarSummary } from "../ui/panel"
import { FailureNotice } from "../response/BlockedNotice"
import { Select } from "../ui/select"
import { EditorSkeleton } from "../ui/skeleton"
import { maxAttachmentBytes } from "../../lib/request/attachments"
import { formatBytes } from "../../lib/byteSize"
import {
  GRPC_METHOD, addUploadedFolder, findMethod, isBlankMessage, mergeProtoFiles, methodKind, parseProtoFiles, readProtoFile, replacedProtoNames,
} from "../../lib/grpc/grpc"
import { GRPC_TEXT as TEXT } from "../../lib/grpc/grpcText"
import { uploadFailureText } from "../../lib/grpc/grpcUploadFailure"
import { isDesktopShell } from "../../lib/shell/windowControls"
import { STREAM_IDLE, selectGrpcStream, useGrpcStreamStore } from "../../lib/grpc/grpcSessions"
import { GrpcLiveStream } from "./GrpcLiveStream"

const tooLargeMessage = (file) => TEXT.tooLarge(file.name, formatBytes(file.size), formatBytes(maxAttachmentBytes()))

function ProtoFilePicker({ files, disabled, onChange, onError }) {
  const inputRef = useRef(null)
  const folderRef = useRef(null)

  const handlePick = async (event) => {
    const picked = Array.from(event.target.files)
    event.target.value = ""
    if (picked.length === 0) return
    const oversized = picked.find((file) => file.size > maxAttachmentBytes())
    if (oversized) {
      onError(tooLargeMessage(oversized))
      return
    }
    onError("")
    onChange(mergeProtoFiles(files, await Promise.all(picked.map(readProtoFile))))
  }

  const handleFolder = async (event) => {
    const picked = Array.from(event.target.files)
    event.target.value = ""
    if (picked.length === 0) return
    const result = await addUploadedFolder(files, picked).catch(() => ({ kind: "failed" }))
    if (result.kind !== "success") {
      onError(uploadFailureText(result.kind))
      return
    }
    onError("")
    onChange(result.files)
  }

  return (
    <>
      <input ref={inputRef} type="file" accept=".proto" multiple className="hidden" onChange={handlePick} />
      <input ref={folderRef} type="file" multiple webkitdirectory="" directory="" className="hidden" onChange={handleFolder} />
      <Button variant="outline" size="sm" disabled={disabled} onClick={() => inputRef.current.click()}>
        <FilePlus />
        {TEXT.addProtos}
      </Button>
      <Button variant="outline" size="sm" disabled={disabled} title={TEXT.addFolderTitle} onClick={() => folderRef.current.click()}>
        <FolderPlus />
        {TEXT.addFolder}
      </Button>
    </>
  )
}

function methodOptions({ services, method, isListed }) {
  return (
    <>
      <option value="">{TEXT.chooseMethod}</option>
      {method && !isListed && <option value={method}>{method}</option>}
      {services.map((service) => (
        <optgroup key={service.name} label={service.name}>
          {service.methods.map((candidate) => (
            <option key={candidate.fullName} value={candidate.fullName}>{candidate.name}</option>
          ))}
        </optgroup>
      ))}
    </>
  )
}

function MethodField({ services, method, isListed, disabled, onChange }) {
  if (!services) {
    return (
      <Input
        dir="ltr"
        value={method}
        onChange={(event) => onChange(event.target.value)}
        placeholder={TEXT.methodPlaceholder}
        aria-label={TEXT.methodLabel}
        disabled={disabled}
        spellCheck={false}
        className="font-mono"
      />
    )
  }
  return (
    <Select value={method} onChange={(event) => onChange(event.target.value)} aria-label={TEXT.methodLabel} disabled={disabled} className="font-mono">
      {methodOptions({ services, method, isListed })}
    </Select>
  )
}

function SchemaNotice({ schema, fileError }) {
  if (fileError) return <Notice tone="destructive" role="alert">{fileError}</Notice>
  if (schema?.error) return <FailureNotice failure={schema} />
  if (schema?.services?.length === 0) return <Notice tone="warning">{TEXT.noServices}</Notice>
  if (!schema) return <Notice>{TEXT.schemaHint}</Notice>
  return null
}

export function GrpcPanel({ tabId, streams, request, schema, editorPath, onUpdateRequest, onProtosChange, onLoadSchema, EditorComponent }) {
  const { method, grpcMethod, grpcMessage, grpcProtos, grpcImportRoots = "" } = request
  const [fileError, setFileError] = useState("")

  const files = useMemo(() => parseProtoFiles(grpcProtos), [grpcProtos])
  const replaced = useMemo(() => replacedProtoNames(files), [files])
  const services = schema?.services
  const selected = useMemo(() => (services ? findMethod(services, grpcMethod) : undefined), [services, grpcMethod])
  const source = files.length > 0 ? files.map((file) => file.name).join(", ") : TEXT.reflection
  const isGrpc = method === GRPC_METHOD
  const isStreaming = useGrpcStreamStore((state) => selectGrpcStream(tabId)(state).status !== STREAM_IDLE)
  const streamedName = useGrpcStreamStore((state) => selectGrpcStream(tabId)(state).method)
  const streamMethod = isStreaming ? findMethod(services ?? [], streamedName) : selected

  const chooseMethod = (fullName) => {
    const chosen = services ? findMethod(services, fullName) : undefined
    const prefill = chosen && isBlankMessage(grpcMessage) ? { grpcMessage: chosen.skeleton } : {}
    onUpdateRequest({ grpcMethod: fullName, ...prefill })
  }

  const removeFiles = () => {
    setFileError("")
    onProtosChange([])
  }

  return (
    <Panel>
      <Toolbar className={STACKED_TOOLBAR}>
        <ToolbarSummary label={TEXT.services} title={source}>{source}</ToolbarSummary>
        {!isGrpc && (
          <Button variant="outline" size="sm" onClick={() => onUpdateRequest({ method: GRPC_METHOD })}>{TEXT.sendAsGrpc}</Button>
        )}
        <ProtoFilePicker files={files} disabled={isStreaming} onChange={onProtosChange} onError={setFileError} />
        {files.length > 0 && <Button variant="outline" size="sm" disabled={isStreaming} onClick={removeFiles}>{TEXT.removeFiles}</Button>}
        <Button variant="outline" size="sm" disabled={Boolean(schema?.loading) || isStreaming} onClick={onLoadSchema}>
          {services ? TEXT.reload : TEXT.load}
        </Button>
      </Toolbar>
      {replaced.length > 0 && <Notice tone="warning">{TEXT.replaced(replaced)}</Notice>}
      {isDesktopShell() && <Toolbar>
        <SectionLabel>{TEXT.importRoots}</SectionLabel>
        <div className="min-w-0 flex-1">
          <Input value={grpcImportRoots} onChange={(event) => onUpdateRequest({ grpcImportRoots: event.target.value })} placeholder={TEXT.importRootsHint} aria-label={TEXT.importRoots} dir="ltr" spellCheck={false} />
        </div>
      </Toolbar>}
      <SchemaNotice schema={schema} fileError={fileError} />
      <Toolbar>
        <SectionLabel>{TEXT.method}</SectionLabel>
        <div className="min-w-0 flex-1">
          <MethodField services={services} method={grpcMethod} isListed={Boolean(selected)} disabled={isStreaming} onChange={chooseMethod} />
        </div>
        {selected && <span className="shrink-0 text-xs text-muted-foreground">{methodKind(selected)}</span>}
        {selected?.clientStreaming && <InfoTip text={TEXT.streamHint} />}
        <Button
          variant="outline"
          size="sm"
          disabled={!selected}
          title={TEXT.useExampleTitle}
          onClick={() => onUpdateRequest({ grpcMessage: selected.skeleton })}
        >
          {TEXT.useExample}
        </Button>
      </Toolbar>
      <div dir="ltr" className="min-h-0 flex-1">
        <Suspense fallback={<EditorSkeleton />}>
          <EditorComponent
            value={grpcMessage}
            onChange={(event) => onUpdateRequest({ grpcMessage: event.target.value })}
            label={TEXT.messageLabel}
            language="json"
            path={editorPath}
            variables
            fileReads={false}
            height="100%"
            surface="body"
          />
        </Suspense>
      </div>
      {streamMethod && <GrpcLiveStream tabId={tabId} method={streamMethod} streams={streams} transport={request.options?.rpcTransport} />}
    </Panel>
  )
}
