import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { FileText, FolderOpen, Upload } from "lucide-react"
import { BrandIcon } from "../ui/brandIcon"
import { Button } from "../ui/button"
import { Field } from "../ui/field"
import { Input } from "../ui/input"
import { Select } from "../ui/select"
import { Textarea } from "../ui/textarea"
import { ShareOpener } from "./ShareOpener"
import { parseImport } from "../../lib/data/importExport"
import { bareAddress, readAddress } from "../../lib/data/importAddress"
import { droppedEntries, pickedEntries, readImportFiles } from "../../lib/data/importerClient"
import { FORMAT_LABELS, IMPORT_FORMATS, IMPORT_TEXT } from "../../lib/data/importText"
import { mayBeSpec } from "../../lib/specs/openapiSpec"
import { canSyncOperations, syncLimitParams } from "../../lib/specs/specSync"
import { SHARE_FILE_EXTENSION, findShareReference } from "../../lib/data/share"
import { SPEC_TEXT } from "../../lib/specs/specText"
import { cn } from "../../lib/utils"
import { useAppStore } from "../../store/appStore"
import { describeCounts } from "../../lib/data/importCounts"
import { notesIn, remarksOf, skippedOf, warningsIn } from "../../lib/data/importRemarks"
import { countImported } from "../../lib/data/importSummary"

const PARSE_DELAY_MS = 300
const ADDRESS_DELAY_MS = 800
const AUTO_FORMAT = "auto"
const SPEC_FORMAT = "openapi"
const HAR_FORMAT = "har"
const ACCEPTED_FILES = `.zip,.json,.yaml,.yml,.xml,.wsdl,.xsd,.har,.bru,.http,.rest,.hurl,.raml,.apib,.md,.sh,.curl,.txt,.${SHARE_FILE_EXTENSION}`

const NOT_PARSED = { source: null, readSource: null, options: null, result: null }

function useParsedImport(source, readSource, options) {
  const [parsed, setParsed] = useState(NOT_PARSED)
  if (!source && parsed !== NOT_PARSED) setParsed(NOT_PARSED)

  useEffect(() => {
    if (!source) return undefined
    let isCurrent = true
    const timer = setTimeout(async () => {
      const result = await readSource(source, options)
      if (isCurrent) setParsed({ source, readSource, options, result })
    }, source.delay ?? PARSE_DELAY_MS)
    return () => {
      isCurrent = false
      clearTimeout(timer)
    }
  }, [source, readSource, options])

  const isParsed = parsed.source === source && parsed.readSource === readSource && parsed.options === options
  return { result: parsed.result, isParsing: Boolean(source) && !isParsed }
}

const sourceLine = (source, counts) => IMPORT_TEXT.sourceLine(source.name, FORMAT_LABELS[source.format] || source.format, describeCounts(counts))

function SourceLines({ result }) {
  const { sources } = result
  const total = countImported(result)
  if (sources.length === 1) return <p className="font-medium text-foreground">{sourceLine(sources[0], total)}</p>
  return (
    <>
      <p className="font-medium text-foreground">{IMPORT_TEXT.totalLine(describeCounts(total))}</p>
      {sources.map((source, index) => (
        <p key={`${source.name}-${index}`} className="pt-1 text-foreground">{sourceLine(source, source)}</p>
      ))}
    </>
  )
}

function ImportSummary({ result, grow, onImport, onBrowse }) {
  const remarks = remarksOf(result)
  const warnings = warningsIn(remarks)
  const notes = notesIn(remarks)
  const skipped = skippedOf(result)
  const isUnlinked = result.spec && !result.spec.source
  const exceedsSync = Boolean(result.spec?.source) && !canSyncOperations(result.spec.operations)
  const isGrowing = grow && (result.sources?.length > 1 || isUnlinked || exceedsSync || notes.length + warnings.length + skipped.length > 0)
  return (
    <div role="status" className={cn("flex items-start gap-3", isGrowing ? "min-h-0 flex-1" : "shrink-0")}>
      <div className={cn("min-w-0 flex-1 overflow-y-auto text-xs [overflow-wrap:anywhere]", isGrowing ? "self-stretch" : "max-h-40")}>
        {result.sources ? <SourceLines result={result} /> : (
          <p className="font-medium text-foreground">
            {result.label}: {describeCounts(countImported(result))}
          </p>
        )}
        {isUnlinked && <p className="pt-1 text-muted-foreground">{SPEC_TEXT.syncNote}</p>}
        {exceedsSync && <p className="pt-1 text-muted-foreground">{SPEC_TEXT.syncLimitNote(syncLimitParams(result.spec.operations))}</p>}
        {notes.map((note) => (
          <p key={note} className="pt-1 text-muted-foreground">{note}</p>
        ))}
        {warnings.map((warning) => (
          <p key={warning} className="pt-1 text-warning">{warning}</p>
        ))}
        {skipped.length > 0 && <p className="pt-1 font-medium text-muted-foreground">{IMPORT_TEXT.skippedHeading}</p>}
        {skipped.map((note) => (
          <p key={note} className="text-muted-foreground">{note}</p>
        ))}
      </div>
      {result.spec && <Button size="sm" variant="outline" onClick={onBrowse}>{SPEC_TEXT.browse}</Button>}
      <Button size="sm" onClick={onImport}>{IMPORT_TEXT.importButton}</Button>
    </div>
  )
}

function ImportFailure({ error, openUrl, onOpenRequest }) {
  return (
    <div className="flex shrink-0 items-start gap-3">
      <p role="alert" className="max-h-32 min-w-0 flex-1 overflow-y-auto whitespace-pre-wrap text-xs text-destructive [overflow-wrap:anywhere]">
        {error}
      </p>
      {openUrl && <Button size="sm" variant="outline" onClick={() => onOpenRequest(openUrl)}>{IMPORT_TEXT.openAsRequest}</Button>}
    </div>
  )
}

function AddressRow({ address, onChange, onLoad, onPickFile }) {
  const submit = (event) => {
    event.preventDefault()
    onLoad()
  }
  return (
    <form onSubmit={submit} className="flex shrink-0 items-center gap-2">
      <Input
        type="text"
        inputMode="url"
        dir="ltr"
        value={address}
        onChange={(event) => onChange(event.target.value)}
        placeholder={SPEC_TEXT.importAddressPlaceholder}
        aria-label={SPEC_TEXT.importAddressLabel}
        spellCheck={false}
      />
      <Button type="submit" variant="outline" size="sm" disabled={address.trim() === ""}>{SPEC_TEXT.load}</Button>
      {onPickFile && (
        <Button variant="outline" size="sm" onClick={onPickFile}>
          <FileText />
          {SPEC_TEXT.chooseSpecFile}
        </Button>
      )}
    </form>
  )
}

function FormatRow({ format, onFormat, showStatic, skipStatic, onSkipStatic }) {
  return (
    <Field label={IMPORT_TEXT.formatLabel} grouped>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Select value={format} onChange={(event) => onFormat(event.target.value)} aria-label={IMPORT_TEXT.formatLabel}>
          {IMPORT_FORMATS.map((option) => <option key={option.value} value={option.value} icon={<BrandIcon brand={option.value} fallback={FileText} />}>{option.label}</option>)}
        </Select>
        {showStatic && (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" checked={skipStatic} onChange={(event) => onSkipStatic(event.target.checked)} />
            {IMPORT_TEXT.skipStatic}
          </label>
        )}
      </div>
    </Field>
  )
}

export function ImportTab({ openapi, importer, onPickSpecFile, onImport, onImportShared, onClose }) {
  const [text, setText] = useState("")
  const [fileName, setFileName] = useState("")
  const [files, setFiles] = useState([])
  const [address, setAddress] = useState("")
  const [remote, setRemote] = useState(null)
  const [fileFailure, setFileFailure] = useState(null)
  const [format, setFormat] = useState(AUTO_FORMAT)
  const [skipStatic, setSkipStatic] = useState(false)
  const [isDragOver, setIsDragOver] = useState(false)
  const fileInputRef = useRef(null)
  const folderInputRef = useRef(null)
  const sharedReference = useMemo(() => findShareReference(text), [text])

  const source = useMemo(() => {
    if (remote) return { remote }
    if (files.length > 0) return { files }
    if (sharedReference === null && text.trim() !== "") return { text, name: fileName || IMPORT_TEXT.pastedName, delay: bareAddress(text, format) ? ADDRESS_DELAY_MS : undefined }
    return null
  }, [remote, files, sharedReference, text, fileName, format])

  const options = useMemo(() => ({ format, skipStatic }), [format, skipStatic])

  const readSource = useCallback(async (input, chosen) => {
    const importOptions = { skipStatic: chosen.skipStatic }
    if (input.remote?.url) return readAddress({ openapi, importer }, input.remote.url, chosen.format, importOptions)
    if (input.remote) return openapi.read(input.remote)
    if (input.files) return importer.read(input.files, chosen.format, importOptions)
    const address = bareAddress(input.text, chosen.format)
    if (address) return readAddress({ openapi, importer }, address, chosen.format, importOptions)
    const mayUseSpec = chosen.format === AUTO_FORMAT || chosen.format === SPEC_FORMAT
    if (mayUseSpec && mayBeSpec(input.text)) return openapi.read({ text: input.text })
    const local = chosen.format === AUTO_FORMAT ? await parseImport(input.text) : { success: false }
    if (local.success) return local
    return importer.read([{ name: input.name, text: input.text }], chosen.format, importOptions)
  }, [openapi, importer])

  const { result, isParsing } = useParsedImport(source, readSource, options)
  const shown = fileFailure || result
  const fromFiles = files.length > 0 || fileName !== ""
  const showStatic = format === HAR_FORMAT || result?.sources?.some((entry) => entry.format === HAR_FORMAT)

  const reset = () => {
    setFileFailure(null)
    setRemote(null)
    setFiles([])
    setFileName("")
  }

  const updateText = (next) => {
    reset()
    setText(next)
  }

  const loadAddress = () => {
    updateText("")
    setRemote({ url: address.trim() })
  }

  const pickSpecFile = async () => {
    const path = await onPickSpecFile(SPEC_TEXT.chooseSpecFile)
    if (!path) return
    updateText("")
    setRemote({ path })
  }

  const readEntries = async (entries) => {
    if (entries.length === 0) return
    reset()
    const read = await readImportFiles(entries)
    if (read.error) {
      setFileFailure({ success: false, error: read.error })
      return
    }
    if (read.files.length === 1 && read.files[0].text.trim() === "") {
      setFileFailure({ success: false, error: IMPORT_TEXT.emptyFile })
      return
    }
    if (read.files.length === 1) {
      setText(read.files[0].text)
      setFileName(read.files[0].name)
      return
    }
    setText("")
    setFiles(read.files)
  }

  const handlePick = (event) => {
    readEntries(pickedEntries(event.target.files))
    event.target.value = ""
  }

  const handleDrop = async (event) => {
    event.preventDefault()
    setIsDragOver(false)
    readEntries(await droppedEntries(event.dataTransfer))
  }

  const handleDragOver = (event) => {
    event.preventDefault()
    setIsDragOver(true)
  }

  const openAsRequest = (url) => {
    useAppStore.getState().openRequestTab({ url })
    onClose()
  }

  const confirmImport = async () => {
    if (result.spec) openapi.importSpec(result)
    else if (!(await onImport(result))) return
    onClose()
  }

  return (
    <>
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={() => setIsDragOver(false)}
        className={cn(
          "flex shrink-0 items-center gap-3 rounded-md max-sm:flex-col max-sm:items-start",
          isDragOver && "ring-1 ring-primary"
        )}
      >
        <input ref={fileInputRef} type="file" multiple accept={ACCEPTED_FILES} onChange={handlePick} className="hidden" />
        <input ref={folderInputRef} type="file" webkitdirectory="" onChange={handlePick} className="hidden" />
        <div className="flex shrink-0 flex-col gap-2">
          <Button variant="outline" size="sm" onClick={() => fileInputRef.current.click()}>
            <Upload />
            {IMPORT_TEXT.chooseFiles}
          </Button>
          <Button variant="outline" size="sm" onClick={() => folderInputRef.current.click()}>
            <FolderOpen />
            {IMPORT_TEXT.chooseFolder}
          </Button>
        </div>
        <p className="min-w-0 flex-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">
          {files.length > 0 ? IMPORT_TEXT.filesSelected(files.length) : fileName || IMPORT_TEXT.dropHint}
        </p>
        {fromFiles && <Button variant="ghost" size="sm" onClick={() => updateText("")}>{IMPORT_TEXT.clearFiles}</Button>}
      </div>

      <FormatRow format={format} onFormat={setFormat} showStatic={showStatic} skipStatic={skipStatic} onSkipStatic={setSkipStatic} />

      {!fromFiles && (
        <>
          <AddressRow address={address} onChange={setAddress} onLoad={loadAddress} onPickFile={onPickSpecFile ? pickSpecFile : null} />
          <Textarea
            value={text}
            onChange={(event) => updateText(event.target.value)}
            placeholder={IMPORT_TEXT.pastePlaceholder}
            aria-label={IMPORT_TEXT.pasteLabel}
            dir="ltr"
            className="min-h-24 flex-1"
          />
        </>
      )}

      {sharedReference !== null && (
        <div className="shrink-0">
          <ShareOpener
            key={sharedReference}
            reference={sharedReference}
            onImport={onImportShared}
            onCancel={() => updateText("")}
            onDone={onClose}
          />
        </div>
      )}
      {isParsing && <p role="status" className="shrink-0 text-xs text-muted-foreground">{IMPORT_TEXT.reading}</p>}
      {!isParsing && shown && !shown.success && <ImportFailure error={shown.error} openUrl={shown.openUrl} onOpenRequest={openAsRequest} />}
      {!isParsing && shown?.success && (
        <ImportSummary result={shown} grow={fromFiles} onImport={confirmImport} onBrowse={() => openapi.browse(shown.spec?.source || remote || { text })} />
      )}
    </>
  )
}
