import { useMemo, useState } from "react"
import { Download, TriangleAlert } from "lucide-react"
import { CopyTextButton } from "../request/CopyTextButton"
import { DEFAULT_DOCS_OPTIONS, DocsOptions } from "./DocsOptions"
import { ScanNotice } from "./ScanNotice"
import { Button } from "../ui/button"
import { Field } from "../ui/field"
import { SegmentedControl } from "../ui/segmented"
import { Select } from "../ui/select"
import { useExportContent } from "../../hooks/useExportContent"
import { useSecretScan } from "../../hooks/useSecretScan"
import { BACKUP_FORMAT, ENVIRONMENT_FORMATS, ZIP_MIME, allFormats, exportFileName, fileStem } from "../../lib/data/exportFormats"
import { SCAN_TEXT } from "../../lib/data/scanText"
import { EXPORT_TEXT } from "../../lib/data/importText"
import { collectionCounts } from "../../lib/data/importCounts"
import { noteExport } from "../../lib/data/exportReminder"
import { collectionFolders } from "../../lib/variables/environmentScope"
import { collectionSelection } from "../../lib/data/shareContent"
import { brokenLinks, usableLinks } from "../../lib/request/links"
import { LINK_TEXT } from "../../lib/tree/treeText"
import { cn } from "../../lib/utils"

const PREVIEW_LIMIT = 20000
const ALL_COLLECTIONS = ""

const previewText = (content) => (content.length > PREVIEW_LIMIT ? `${content.slice(0, PREVIEW_LIMIT)}\n…` : content)

function ExportReport({ notes, warnings, tool }) {
  if (notes.length === 0 && warnings.length === 0) return null
  const hasWarnings = warnings.length > 0
  return (
    <section
      role="status"
      aria-label={EXPORT_TEXT.reportLabel}
      className="flex shrink-0 flex-col gap-3 text-xs [overflow-wrap:anywhere]"
    >
      {hasWarnings && (
        <div className="flex flex-col gap-1.5">
          <h3 className="flex items-center gap-1.5 font-medium text-foreground">
            <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0 text-warning" />
            {EXPORT_TEXT.checkHeading(warnings.length, tool)}
          </h3>
          <ul className="flex list-disc flex-col gap-1 ps-5 text-foreground marker:text-warning">
            {warnings.map((warning, index) => <li key={index}>{warning}</li>)}
          </ul>
        </div>
      )}
      {notes.length > 0 && (
        <div className={cn("flex flex-col gap-1 text-muted-foreground", hasWarnings && "border-t border-border pt-2")}>
          <h3 className="font-medium">{EXPORT_TEXT.changedHeading(tool)}</h3>
          <ul className="flex flex-col gap-0.5">
            {notes.map((note, index) => <li key={index}>{note}</li>)}
          </ul>
        </div>
      )}
    </section>
  )
}

function CollectionPicker({ collections, value, onChange }) {
  if (collections.length < 2) return null
  return (
    <Field label={EXPORT_TEXT.collectionField}>
      <Select value={value} onChange={(event) => onChange(event.target.value)} aria-label={EXPORT_TEXT.collectionField}>
        <option value={ALL_COLLECTIONS}>{EXPORT_TEXT.allCollections}</option>
        {collections.map((collection) => <option key={collection.id} value={collection.id}>{collection.name}</option>)}
      </Select>
    </Field>
  )
}

export function ExportTab({ initialCollectionId, requests, folders, environments, globals, collectionVariables, variables, variablesFor, settings, sharedOrder, flows = [], importer, scan, onGoToRequest, onSaveFile, onSaveBase64 }) {
  const formats = useMemo(() => allFormats(), [])
  const [formatId, setFormatId] = useState(BACKUP_FORMAT)
  const collections = useMemo(() => collectionFolders(folders), [folders])
  const [collectionId, setCollectionId] = useState(() => (collections.some((candidate) => candidate.id === initialCollectionId) ? initialCollectionId : ALL_COLLECTIONS))
  const collection = collections.find((candidate) => candidate.id === collectionId)
  const scoped = useMemo(() => collectionSelection({ requests, folders, environments }, collectionId), [requests, folders, environments, collectionId])
  const scanned = useMemo(
    () => ({ ...scoped, variables: collectionVariables?.variables, settings }),
    [scoped, collectionVariables, settings]
  )
  const scanState = useSecretScan(scan, scanned, false)
  const [docsOptions, setDocsOptions] = useState(DEFAULT_DOCS_OPTIONS)
  const [includeSecrets, setIncludeSecrets] = useState(false)

  const format = formats.find((candidate) => candidate.value === formatId)
  const resolvesHere = !format.backend && format.value !== BACKUP_FORMAT
  const exported = useMemo(() => (resolvesHere ? usableLinks(scoped.requests) : scoped.requests), [resolvesHere, scoped.requests])
  const skippedLinks = useMemo(() => (resolvesHere ? brokenLinks(scoped.requests) : []), [resolvesHere, scoped.requests])
  const data = useMemo(
    () => ({ ...scoped, requests: exported, globals, collectionVariables, variables: collectionId && variablesFor ? variablesFor(collectionId) : variables, settings, sharedOrder, flows: collectionId ? [] : flows }),
    [scoped, exported, globals, collectionId, collectionVariables, variables, variablesFor, settings, sharedOrder, flows]
  )
  const { content, error, notes, warnings, isPending, reply } = useExportContent({ format, data, importer, includeSecrets, docsOptions })
  const allWarnings = [...warnings, ...skippedLinks.map((link) => LINK_TEXT.exportSkipped(link.linkProblem))]
  const isBackup = format.value === BACKUP_FORMAT
  const hasSecretsOption = format.backend || format.redactsSecrets
  const save = () => {
    if (reply?.archive) onSaveBase64(`${fileStem(collection)}.zip`, reply.archive, ZIP_MIME)
    else onSaveFile(exportFileName(format, collection), reply ? reply.files[0].text : content, format.mime)
    if (isBackup) noteExport()
  }

  return (
    <>
      <CollectionPicker collections={collections} value={collectionId} onChange={setCollectionId} />

      <Field label={EXPORT_TEXT.formatField} grouped>
        <SegmentedControl label={EXPORT_TEXT.formatLabel} options={formats} value={formatId} onChange={setFormatId} />
      </Field>

      <div className="flex shrink-0 items-center justify-end gap-2">
        <CopyTextButton text={content} />
        <Button size="sm" onClick={save} disabled={!content || isPending}>
          <Download />
          {EXPORT_TEXT.saveFile}
        </Button>
      </div>

      {hasSecretsOption && (
        <label className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={includeSecrets} onChange={(event) => setIncludeSecrets(event.target.checked)} />
          {EXPORT_TEXT.includeSecrets}
          <span>{includeSecrets ? EXPORT_TEXT.secretsWarning : EXPORT_TEXT.secretsNote}</span>
        </label>
      )}

      {format.hasDocsOptions && <DocsOptions options={docsOptions} onChange={setDocsOptions} />}

      <p className="shrink-0 text-xs text-muted-foreground">
        {EXPORT_TEXT.summary(format.description, collectionCounts({ ...scoped, environments: ENVIRONMENT_FORMATS.includes(format.value) ? scoped.environments : null, flows: isBackup ? data.flows : null }, { named: Boolean(collection) }), collection?.name)}
      </p>

      <ExportReport notes={notes} warnings={allWarnings} tool={format.label} />

      <ScanNotice state={scanState} advice={hasSecretsOption && !includeSecrets ? SCAN_TEXT.foundExportPlaceholders : SCAN_TEXT.foundExport} onGoToRequest={onGoToRequest} />

      {error ? (
        <p role="alert" className="text-xs text-destructive [overflow-wrap:anywhere]">{EXPORT_TEXT.failed(error)}</p>
      ) : (
        <pre
          aria-label={EXPORT_TEXT.previewLabel}
          className="min-h-48 flex-1 overflow-y-auto overflow-x-hidden whitespace-pre-wrap rounded-md border border-border p-3 font-mono text-xs leading-relaxed text-foreground [overflow-wrap:anywhere]"
        >
          {previewText(content)}
        </pre>
      )}
    </>
  )
}
