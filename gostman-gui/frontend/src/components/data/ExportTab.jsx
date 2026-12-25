import { useEffect, useMemo, useState } from "react"
import { Download, TriangleAlert } from "lucide-react"
import { CopyTextButton } from "../request/CopyTextButton"
import { DEFAULT_DOCS_OPTIONS, DocsOptions } from "./DocsOptions"
import { ScanNotice } from "./ScanNotice"
import { Button } from "../ui/button"
import { Field } from "../ui/field"
import { SegmentedControl } from "../ui/segmented"
import { Select } from "../ui/select"
import { useSecretScan } from "../../hooks/useSecretScan"
import { SCAN_TEXT } from "../../lib/data/scanText"
import { buildDocs } from "../../lib/docs"
import { EXPORT_TEXT } from "../../lib/data/importText"
import { noteExport } from "../../lib/data/exportReminder"
import { withoutExportSecrets } from "../../lib/secrets/exportRedaction"
import { collectionFolders } from "../../lib/variables/environmentScope"
import { collectionSelection } from "../../lib/data/shareContent"
import { brokenLinks, usableLinks } from "../../lib/request/links"
import { LINK_TEXT } from "../../lib/tree/treeText"
import { messageOf } from "../../lib/response/responseError"
import { cn } from "../../lib/utils"
import {
  exportToGostman,
  exportToMarkdown,
  exportToPostman,
} from "../../lib/data/importExport"
import { JSON_TYPE } from "../../lib/request/bodyMime"

const PREVIEW_LIMIT = 20000
const FILE_BASE_NAME = "gostman-export"
const ZIP_MIME = "application/zip"
const BACKUP_FORMAT = "gostman"
const ALL_COLLECTIONS = ""
const ENVIRONMENT_FORMATS = [BACKUP_FORMAT, "bruno", "http"]
const UNSAFE_NAME_CHARACTERS = new Set(["\\", "/", ":", "*", "?", "\"", "<", ">", "|"])

const fileStem = (collection) => (
  collection ? Array.from(collection.name, (character) => (UNSAFE_NAME_CHARACTERS.has(character) ? " " : character)).join("").trim() || FILE_BASE_NAME : FILE_BASE_NAME
)

const toJSON = (value) => JSON.stringify(value, null, 2)

const exportFormats = () => [
  {
    value: BACKUP_FORMAT,
    ...EXPORT_TEXT.formats.gostman,
    extension: "json",
    mime: JSON_TYPE,
    build: ({ requests, folders, environments, settings, collectionVariables, sharedOrder, globals, flows }) => toJSON(exportToGostman(requests, folders, environments, settings, collectionVariables, sharedOrder, globals, flows)),
  },
  {
    value: "postman",
    ...EXPORT_TEXT.formats.postman,
    extension: "postman_collection.json",
    mime: JSON_TYPE,
    adapt: "postman",
    redactsSecrets: true,
    build: ({ requests, folders, variables, settings, sharedOrder }) => toJSON(exportToPostman(requests, folders, { variables, settings, sharedOrder })),
  },
  {
    value: "openapi-json",
    ...EXPORT_TEXT.formats.openapiJson,
    extension: "openapi.json",
    mime: JSON_TYPE,
    backend: "openapi",
  },
  {
    value: "openapi-yaml",
    ...EXPORT_TEXT.formats.openapiYaml,
    extension: "openapi.yaml",
    mime: "text/yaml",
    backend: "openapi-yaml",
  },
  {
    value: "markdown",
    ...EXPORT_TEXT.formats.markdown,
    extension: "md",
    mime: "text/markdown",
    build: ({ requests, folders }) => exportToMarkdown(requests, folders),
  },
  {
    value: "html",
    ...EXPORT_TEXT.formats.html,
    fileName: "api-docs.html",
    mime: "text/html",
    hasDocsOptions: true,
    build: ({ requests, folders, settings, docsOptions }) => buildDocs({ requests, folders, settings }, docsOptions),
  },
]

const backendFormats = () => [
  { value: "bruno", ...EXPORT_TEXT.formats.bruno, mime: ZIP_MIME, backend: "bruno" },
  { value: "curl", ...EXPORT_TEXT.formats.curl, fileName: "requests.sh", mime: "text/x-shellscript", backend: "curl" },
  { value: "har", ...EXPORT_TEXT.formats.har, fileName: "requests.har", mime: JSON_TYPE, backend: "har" },
  { value: "http", ...EXPORT_TEXT.formats.http, fileName: "requests.http", mime: "text/plain", backend: "http" },
  { value: "hurl", ...EXPORT_TEXT.formats.hurl, fileName: "requests.hurl", mime: "text/plain", backend: "hurl" },
]

const NEWLINE = String.fromCharCode(10)

const previewOf = (files) => (
  files.length === 1 ? files[0].text : files.map((file) => [EXPORT_TEXT.fileHeading(file.name), file.text].join(NEWLINE)).join(NEWLINE + NEWLINE)
)

const toCollection = ({ requests, folders, environments, variables, settings, sharedOrder }) => (
  { requests, folders, environments, settings, variables: JSON.stringify(variables || {}), sharedOrder }
)

const NOT_ADAPTED = { adapted: null, notes: [], warnings: [], isAdapting: false }
const NOT_SETTLED = { ...NOT_ADAPTED, format: null, data: null, importer: null }

function useAdaptedScripts(format, data, importer) {
  const [settled, setSettled] = useState(NOT_SETTLED)
  if (!format.adapt && settled !== NOT_SETTLED) setSettled(NOT_SETTLED)

  useEffect(() => {
    if (!format.adapt) return undefined
    let isCurrent = true
    const settle = (next) => isCurrent && setSettled({ format, data, importer, isAdapting: false, ...next })
    importer.adapt(format.adapt, toCollection(data))
      .then(({ collection, notes, warnings }) => settle({
        adapted: { ...data, requests: collection.requests, folders: collection.folders, settings: collection.settings },
        notes: notes || [],
        warnings: warnings || [],
      }))
      .catch((error) => settle({ adapted: data, notes: [], warnings: [EXPORT_TEXT.adaptFailed(error.message)] }))
    return () => {
      isCurrent = false
    }
  }, [format, data, importer])

  if (!format.adapt) return NOT_ADAPTED
  const isSettled = settled.format === format && settled.data === data && settled.importer === importer
  return isSettled ? settled : { ...settled, isAdapting: true }
}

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

const NOT_BUILT = { format: null, data: null, importer: null, includeSecrets: null, reply: null, error: "" }

function useBackendExport(format, data, importer, includeSecrets) {
  const [settled, setSettled] = useState(NOT_BUILT)

  useEffect(() => {
    if (!format.backend) return undefined
    let isCurrent = true
    const settle = (next) => isCurrent && setSettled({ format, data, importer, includeSecrets, ...next })
    importer.build(format.backend, toCollection(data), { includeSecrets })
      .then((reply) => settle({ reply, error: "" }))
      .catch((error) => settle({ reply: null, error: error.message }))
    return () => {
      isCurrent = false
    }
  }, [format, data, importer, includeSecrets])

  const isSettled = settled.format === format && settled.data === data && settled.importer === importer && settled.includeSecrets === includeSecrets
  return { reply: settled.reply, error: settled.error, isBuilding: Boolean(format.backend) && !isSettled }
}

const FORMAT_BRANDS = { postman: "postman", "openapi-json": "openapi", "openapi-yaml": "openapi", bruno: "bruno", curl: "curl" }

const allFormats = () => [...exportFormats(), ...backendFormats()].map((format) => ({ ...format, brand: FORMAT_BRANDS[format.value] }))

function buildExport(format, data) {
  try {
    return { content: format.build(data), error: "" }
  } catch (error) {
    return { content: "", error: messageOf(error) }
  }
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

export function ExportTab({ requests, folders, environments, globals, collectionVariables, variables, variablesFor, settings, sharedOrder, flows = [], importer, scan, onGoToRequest, onSaveFile, onSaveBase64 }) {
  const formats = useMemo(() => allFormats(), [])
  const [formatId, setFormatId] = useState(BACKUP_FORMAT)
  const [collectionId, setCollectionId] = useState(ALL_COLLECTIONS)
  const collections = useMemo(() => collectionFolders(folders), [folders])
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
  const scripts = useAdaptedScripts(format, data, importer)
  const source = format.adapt ? scripts.adapted : data
  const redaction = useMemo(
    () => (format.redactsSecrets && !includeSecrets && source ? withoutExportSecrets({ ...source, variables: source.variables || {} }) : null),
    [format, includeSecrets, source]
  )
  const local = useMemo(
    () => (format.backend || !source ? { content: "", error: "" } : buildExport(format, { ...source, ...redaction?.collection, docsOptions, includeSecrets })),
    [format, source, redaction, docsOptions, includeSecrets]
  )
  const remote = useBackendExport(format, data, importer, includeSecrets)
  const content = format.backend ? (remote.reply ? previewOf(remote.reply.files) : "") : local.content
  const error = format.backend ? remote.error : local.error
  const report = format.backend ? { notes: remote.reply?.notes || [], warnings: remote.reply?.warnings || [] } : scripts
  const blanked = redaction?.blanked ?? []
  const placeholders = redaction?.placeholders ?? []
  const unchecked = redaction?.unchecked ?? []
  const warnings = [...report.warnings, ...(blanked.length > 0 ? [EXPORT_TEXT.blankedVariables(blanked)] : []), ...(placeholders.length > 0 ? [EXPORT_TEXT.placeholderVariables(placeholders)] : []), ...(unchecked.length > 0 ? [EXPORT_TEXT.uncheckedBodies(unchecked)] : []), ...skippedLinks.map((link) => LINK_TEXT.exportSkipped(link.linkProblem))]
  const save = () => {
    if (format.backend && remote.reply?.archive) onSaveBase64(`${fileStem(collection)}.zip`, remote.reply.archive, ZIP_MIME)
    else if (format.backend) onSaveFile(format.fileName || `${fileStem(collection)}.${format.extension}`, remote.reply.files[0].text, format.mime)
    else onSaveFile(format.fileName || `${fileStem(collection)}.${format.extension}`, content, format.mime)
    if (format.value === BACKUP_FORMAT) noteExport()
  }
  const preview = content.length > PREVIEW_LIMIT ? `${content.slice(0, PREVIEW_LIMIT)}\n…` : content

  return (
    <>
      <CollectionPicker collections={collections} value={collectionId} onChange={setCollectionId} />

      <Field label={EXPORT_TEXT.formatField} grouped>
        <SegmentedControl label={EXPORT_TEXT.formatLabel} options={formats} value={formatId} onChange={setFormatId} />
      </Field>

      <div className="flex shrink-0 items-center justify-end gap-2">
        <CopyTextButton text={content} />
        <Button size="sm" onClick={save} disabled={!content || remote.isBuilding || scripts.isAdapting}>
          <Download />
          {EXPORT_TEXT.saveFile}
        </Button>
      </div>

      {(format.backend || format.redactsSecrets) && (
        <label className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={includeSecrets} onChange={(event) => setIncludeSecrets(event.target.checked)} />
          {EXPORT_TEXT.includeSecrets}
          <span>{includeSecrets ? EXPORT_TEXT.secretsWarning : EXPORT_TEXT.secretsNote}</span>
        </label>
      )}

      {format.hasDocsOptions && <DocsOptions options={docsOptions} onChange={setDocsOptions} />}

      <p className="shrink-0 text-xs text-muted-foreground">
        {EXPORT_TEXT.summary(format.description, { ...scoped, environments: ENVIRONMENT_FORMATS.includes(format.value) ? scoped.environments : null, flows: format.value === BACKUP_FORMAT ? data.flows : null }, collection?.name)}
      </p>

      <ExportReport notes={report.notes} warnings={warnings} tool={format.label} />

      <ScanNotice state={scanState} advice={SCAN_TEXT.foundExport} onGoToRequest={onGoToRequest} />

      {error ? (
        <p role="alert" className="text-xs text-destructive [overflow-wrap:anywhere]">{EXPORT_TEXT.failed(error)}</p>
      ) : (
        <pre
          aria-label={EXPORT_TEXT.previewLabel}
          className="min-h-48 flex-1 overflow-y-auto overflow-x-hidden whitespace-pre-wrap rounded-md border border-border p-3 font-mono text-xs leading-relaxed text-foreground [overflow-wrap:anywhere]"
        >
          {preview}
        </pre>
      )}
    </>
  )
}
