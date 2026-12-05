import { useEffect, useMemo, useRef, useState } from "react"
import { ChevronRight, ExternalLink, Search, Upload } from "lucide-react"
import { generateAllSnippets } from "../../lib/codegen/codeGenerator"
import { buildOpenLinks } from "../../lib/data/openSource"
import { clientUrl } from "../../lib/data/sharedLink"
import { cn } from "../../lib/utils"
import { convertSpec, loadSpecFromUrl, readSpecFile } from "../../apiTools/openapiSource"
import { curlRequest, describeSpec, filterOperations, groupOperations, operationDetail, parseSpec, specFileName } from "../../apiTools/openapiModel"
import { Badge } from "../ui/badge"
import { Button, buttonVariants } from "../ui/button"
import { CopyButton, ErrorNote, Note, OpenInGostmanButton, TOOL_INPUT, TOOL_TEXTAREA, ToolPanel } from "./toolKit"

const PARSE_DELAY_MS = 400
const OPERATION_WINDOW = 100
const DESCRIPTION_PREVIEW = 1200
const SPEC_FILES = ".json,.yaml,.yml,.txt"
const WEB_URL = /^https?:\/\//i
const METHOD_VARIANTS = { GET: "success", POST: "redirect", PUT: "clientError", PATCH: "clientError", DELETE: "serverError" }
const ENGINE_NOTE = "That address does not allow other sites to read it, so Gostman's stateless function fetched it for you. Nothing is stored."
const PRIVACY_NOTE = "Viewing runs in your browser and nothing is uploaded. Open in Gostman converts the spec on Gostman's stateless engine function, which does not store it."

const clipped = (text) => (text.length > DESCRIPTION_PREVIEW ? `${text.slice(0, DESCRIPTION_PREVIEW)}…` : text)

function useSpecDrop(onFile) {
  const [over, setOver] = useState(false)
  return {
    over,
    handlers: {
      onDragOver: (event) => {
        event.preventDefault()
        setOver(true)
      },
      onDragLeave: () => setOver(false),
      onDrop: (event) => {
        event.preventDefault()
        setOver(false)
        const [file] = event.dataTransfer.files
        if (file) onFile(file)
      },
    },
  }
}

function SpecFileButton({ onFile }) {
  const input = useRef(null)
  const pick = (event) => {
    const [file] = event.target.files
    event.target.value = ""
    if (file) onFile(file)
  }
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => input.current.click()}>
        <Upload aria-hidden="true" />
        Open a file
      </Button>
      <input ref={input} type="file" accept={SPEC_FILES} onChange={pick} className="hidden" aria-label="Open a spec file" />
    </>
  )
}

function ExternalRef({ reference }) {
  if (!WEB_URL.test(reference)) return <code className="font-mono text-xs text-muted-foreground">{reference}</code>
  return <a href={reference} target="_blank" rel="noopener noreferrer nofollow" className="break-all font-mono text-xs underline underline-offset-2">{reference}</a>
}

function SchemaNode({ node }) {
  return (
    <li>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-0.5">
        {node.name !== null ? <span className="font-mono text-xs text-foreground">{node.name === "" ? '""' : node.name}</span> : null}
        {node.required ? <span className="text-2xs text-destructive">required</span> : null}
        <span className={cn("font-mono text-xs", node.circular ? "text-warning" : "text-muted-foreground")}>{node.label}</span>
        {node.ref ? <Badge>{node.ref}</Badge> : null}
        {node.deprecated ? <Badge variant="outline">deprecated</Badge> : null}
        {node.external ? <ExternalRef reference={node.external} /> : null}
        {node.note ? <span className="text-xs text-muted-foreground">{node.note}</span> : null}
        {node.enumText ? <span className="font-mono text-xs text-muted-foreground">{node.enumText}</span> : null}
        {node.description ? <span className="text-xs text-muted-foreground">{node.description}</span> : null}
      </div>
      <SchemaChildren nodes={node.children} />
    </li>
  )
}

function SchemaChildren({ nodes }) {
  if (!nodes || nodes.length === 0) return null
  return (
    <ul className="ml-1.5 border-l border-border/60 pl-3">
      {nodes.map((child, index) => <SchemaNode key={index} node={child} />)}
    </ul>
  )
}

function SchemaTree({ tree }) {
  if (!tree || !tree.root) return null
  return (
    <div>
      <ul><SchemaNode node={tree.root} /></ul>
      {tree.truncated ? <Note>Some fields are not shown because this schema is very large.</Note> : null}
    </div>
  )
}

function MediaEntries({ entries }) {
  if (entries.length === 0) return <Note>No content.</Note>
  return (
    <div className="flex flex-col gap-3">
      {entries.map((entry, index) => (
        <div key={index}>
          {entry.mediaType ? <p className="font-mono text-xs text-muted-foreground">{entry.mediaType}</p> : null}
          {entry.tree ? <SchemaTree tree={entry.tree} /> : <Note>No schema.</Note>}
        </div>
      ))}
    </div>
  )
}

function ParametersTable({ parameters }) {
  if (parameters.length === 0) return <Note>No parameters.</Note>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-border/60 text-muted-foreground">
            <th className="py-1 pr-3 font-medium">Name</th>
            <th className="py-1 pr-3 font-medium">In</th>
            <th className="py-1 pr-3 font-medium">Required</th>
            <th className="py-1 pr-3 font-medium">Type</th>
          </tr>
        </thead>
        <tbody>
          {parameters.map((parameter, index) => (
            <tr key={index} className="border-b border-border/40 align-top">
              <td className="py-1 pr-3 font-mono">
                {parameter.unresolved ? <ExternalRef reference={parameter.unresolved} /> : parameter.name}
                {parameter.deprecated ? <Badge variant="outline" className="ml-2">deprecated</Badge> : null}
                {parameter.description ? <span className="mt-0.5 block font-sans text-muted-foreground">{parameter.description}</span> : null}
              </td>
              <td className="py-1 pr-3 font-mono">{parameter.location}</td>
              <td className="py-1 pr-3">{parameter.required ? "yes" : "no"}</td>
              <td className="py-1 pr-3 font-mono">{parameter.type}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Block({ title, children }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</h4>
      {children}
    </section>
  )
}

function RequestBody({ body }) {
  if (!body) return null
  if (body.unresolved) return <Block title="Request body"><ExternalRef reference={body.unresolved} /></Block>
  return (
    <Block title={body.required ? "Request body (required)" : "Request body"}>
      {body.description ? <p className="text-xs text-muted-foreground">{body.description}</p> : null}
      <MediaEntries entries={body.content} />
    </Block>
  )
}

function Responses({ responses }) {
  if (responses.length === 0) return <Note>No responses are listed.</Note>
  return (
    <div className="flex flex-col gap-3">
      {responses.map((response, index) => (
        <div key={index}>
          <p className="text-xs"><span className="font-mono font-medium">{response.status}</span> <span className="text-muted-foreground">{response.unresolved ? "unresolved reference" : response.description}</span></p>
          <MediaEntries entries={response.content} />
        </div>
      ))}
    </div>
  )
}

function OperationDetail({ model, operation }) {
  const detail = useMemo(() => operationDetail(model, operation), [model, operation])
  const request = useMemo(() => curlRequest(model, operation, detail), [model, operation, detail])
  const curl = useMemo(() => generateAllSnippets(request).curl, [request])
  return (
    <div className="flex flex-col gap-4 border-t border-border/60 px-3 py-3">
      {detail.description ? <p className="whitespace-pre-line text-xs leading-relaxed text-muted-foreground">{clipped(detail.description)}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        <CopyButton text={curl} label="Copy as curl" />
        <span className="break-all font-mono text-xs text-muted-foreground">{request.url}</span>
      </div>
      <Block title="Parameters"><ParametersTable parameters={detail.parameters} /></Block>
      <RequestBody body={detail.requestBody} />
      <Block title="Responses"><Responses responses={detail.responses} /></Block>
    </div>
  )
}

function OperationRow({ model, operation, open, onToggle, panelId }) {
  return (
    <li className="rounded-md border border-border/60 bg-background">
      <button type="button" aria-expanded={open} aria-controls={panelId} onClick={onToggle} className="flex w-full min-w-0 items-center gap-2 px-3 py-2 text-left">
        <ChevronRight aria-hidden="true" className={cn("size-3.5 shrink-0 text-muted-foreground", open && "rotate-90")} />
        <Badge variant={METHOD_VARIANTS[operation.method] ?? "default"} className="w-14 justify-center font-mono uppercase">{operation.method}</Badge>
        <span className={cn("min-w-0 break-all font-mono text-xs", operation.deprecated && "line-through")}>{operation.path}</span>
        {operation.deprecated ? <Badge variant="outline">deprecated</Badge> : null}
        {operation.summary ? <span className="hidden min-w-0 truncate text-xs text-muted-foreground md:inline">{operation.summary}</span> : null}
      </button>
      {open ? <div id={panelId}><OperationDetail model={model} operation={operation} /></div> : null}
    </li>
  )
}

function OperationGroups({ model, groups, isOpen, onToggle }) {
  return (
    <div className="flex flex-col gap-5">
      {groups.map((group, groupIndex) => (
        <section key={group.name || `untagged-${groupIndex}`}>
          <h3 className="text-sm font-medium">{group.name || "Untagged"}</h3>
          {group.description ? <p className="mb-2 text-xs text-muted-foreground">{clipped(group.description)}</p> : null}
          <ul className="mt-2 flex flex-col gap-1.5">
            {group.operations.map((operation) => (
              <OperationRow key={operation.id} model={model} operation={operation} open={isOpen(operation)} onToggle={() => onToggle(operation)} panelId={`operation-${groupIndex}-${operation.id}`} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function Issues({ issues }) {
  if (issues.length === 0) return null
  return (
    <ul className="flex flex-col gap-1.5">
      {issues.map((entry, index) => (
        <li key={index} className={cn("rounded-md border px-3 py-2 text-xs", entry.level === "error" ? "border-destructive/40 bg-destructive/10" : "border-warning/40 bg-warning/10")}>{entry.message}</li>
      ))}
    </ul>
  )
}

function SpecHeader({ model }) {
  const heading = model.title || "Untitled API"
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-2">
        <h3 className="text-base font-semibold">{heading}</h3>
        {model.apiVersion ? <Badge>{model.apiVersion}</Badge> : null}
        <Badge variant="outline">{model.kind === "swagger2" ? "Swagger" : "OpenAPI"} {model.specVersion}</Badge>
      </div>
      {model.description ? <p className="whitespace-pre-line text-xs leading-relaxed text-muted-foreground">{clipped(model.description)}</p> : null}
      <ul className="flex flex-col gap-0.5">
        {model.servers.map((server, index) => (
          <li key={index} className="text-xs"><span className="font-mono">{String(server.url)}</span>{typeof server.description === "string" && server.description ? <span className="text-muted-foreground"> {server.description}</span> : null}</li>
        ))}
      </ul>
    </div>
  )
}

function OpenAction({ model, text, fileName }) {
  const link = useMemo(() => {
    if (!model.sourceUrl) return ""
    try {
      return buildOpenLinks(model.sourceUrl, clientUrl(window.location.origin)).web
    } catch {
      return ""
    }
  }, [model.sourceUrl])
  if (link) {
    return (
      <a href={link} target="_blank" rel="noopener" className={buttonVariants()}>
        <ExternalLink aria-hidden="true" />
        Open in Gostman
      </a>
    )
  }
  return <OpenInGostmanButton build={() => convertSpec(text, specFileName(text, fileName))} />
}

function SpecInput({ text, onEdit, onFile, onLoadAddress, busy, error, note }) {
  const [address, setAddress] = useState("")
  const drop = useSpecDrop(onFile)
  const submit = (event) => {
    event.preventDefault()
    onLoadAddress(address)
  }
  return (
    <ToolPanel title="Your spec" actions={<SpecFileButton onFile={onFile} />}>
      <div {...drop.handlers} className={cn("rounded-md", drop.over && "ring-1 ring-ring")}>
        <label className="sr-only" htmlFor="openapi-spec">OpenAPI or Swagger spec, YAML or JSON</label>
        <textarea id="openapi-spec" value={text} onChange={(event) => onEdit(event.target.value)} rows={10} spellCheck={false} className={TOOL_TEXTAREA} placeholder="Paste a YAML or JSON spec, or drop a file here." />
      </div>
      <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="openapi-address">Address of a spec</label>
        <input id="openapi-address" type="url" value={address} onChange={(event) => setAddress(event.target.value)} className={cn(TOOL_INPUT, "min-w-0 flex-1")} placeholder="https://example.com/openapi.yaml" />
        <Button type="submit" variant="outline" size="sm" disabled={busy || address.trim() === ""}>{busy ? "Loading…" : "Load from address"}</Button>
      </form>
      <ErrorNote message={error} />
      {note ? <Note>{note}</Note> : null}
    </ToolPanel>
  )
}

function Viewer({ model, text, fileName, openKeys, onToggle }) {
  const [query, setQuery] = useState("")
  const [limit, setLimit] = useState(OPERATION_WINDOW)
  const matching = useMemo(() => filterOperations(model.operations, query), [model, query])
  const shown = useMemo(() => matching.slice(0, limit), [matching, limit])
  const groups = useMemo(() => groupOperations(shown, model.tags), [shown, model.tags])
  const isOpen = (operation) => (openKeys === null ? operation.id === 0 : openKeys.has(operation.key))
  return (
    <ToolPanel title="API reference" actions={<OpenAction model={model} text={text} fileName={fileName} />}>
      <SpecHeader model={model} />
      <Issues issues={model.issues} />
      <Note>{PRIVACY_NOTE}</Note>
      {model.operations.length > 0 ? (
        <>
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
            <label className="sr-only" htmlFor="openapi-search">Search operations</label>
            <input id="openapi-search" type="search" value={query} onChange={(event) => { setQuery(event.target.value); setLimit(OPERATION_WINDOW) }} className={cn(TOOL_INPUT, "pl-8")} placeholder="Search by path, method, summary or tag" />
          </div>
          <p className="text-xs text-muted-foreground">{matching.length === model.operations.length ? `${matching.length} operations` : `${matching.length} of ${model.operations.length} operations`}</p>
          <OperationGroups model={model} groups={groups} isOpen={isOpen} onToggle={onToggle} />
          {matching.length > shown.length ? (
            <div><Button variant="outline" size="sm" onClick={() => setLimit(limit + OPERATION_WINDOW)}>Show {Math.min(OPERATION_WINDOW, matching.length - shown.length)} more of {matching.length - shown.length} hidden</Button></div>
          ) : null}
        </>
      ) : null}
    </ToolPanel>
  )
}

export function OpenApiTool({ example }) {
  const [text, setText] = useState(example)
  const [parsedText, setParsedText] = useState(example)
  const [source, setSource] = useState({ url: "", via: "", name: "" })
  const [openKeys, setOpenKeys] = useState(null)
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState("")
  const edited = useRef(false)

  useEffect(() => {
    if (!edited.current) return undefined
    const timer = setTimeout(() => setParsedText(text), PARSE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [text])

  const parsed = useMemo(() => parseSpec(parsedText), [parsedText])
  const model = useMemo(() => (parsed.doc ? describeSpec(parsed.doc, { sourceUrl: source.url }) : null), [parsed, source.url])

  const accept = (nextText, nextSource) => {
    edited.current = false
    setText(nextText)
    setParsedText(nextText)
    setSource(nextSource)
    setOpenKeys(new Set())
    setLoadError("")
  }

  const edit = (nextText) => {
    edited.current = true
    setText(nextText)
    setSource({ url: "", via: "", name: "" })
    setLoadError("")
  }

  const openFile = async (file) => {
    const read = await readSpecFile(file)
    if (read.error) setLoadError(read.error)
    else accept(read.text, { url: "", via: "", name: file.name })
  }

  const loadAddress = async (address) => {
    setBusy(true)
    setLoadError("")
    const loaded = await loadSpecFromUrl(address)
    setBusy(false)
    if (loaded.error) setLoadError(loaded.error)
    else accept(loaded.text, { url: loaded.url, via: loaded.via, name: "" })
  }

  const toggle = (operation) => {
    const next = new Set(openKeys === null ? (model.operations[0] ? [model.operations[0].key] : []) : openKeys)
    if (next.has(operation.key)) next.delete(operation.key)
    else next.add(operation.key)
    setOpenKeys(next)
  }

  const note = source.via === "engine" ? ENGINE_NOTE : source.via === "browser" ? "Loaded straight from that address by your browser." : ""
  const error = loadError || (parsed.error ?? "")

  return (
    <div className="flex flex-col gap-4">
      <SpecInput text={text} onEdit={edit} onFile={openFile} onLoadAddress={loadAddress} busy={busy} error={error} note={note} />
      {model ? <Viewer key={source.url + source.name} model={model} text={parsedText} fileName={source.name} openKeys={openKeys} onToggle={toggle} /> : null}
    </div>
  )
}
