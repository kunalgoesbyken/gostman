import { useDeferredValue, useMemo, useRef, useState } from "react"
import { Check, Copy, FileUp, RotateCcw } from "lucide-react"
import { Badge } from "../ui/badge"
import { Button } from "../ui/button"
import { Checkbox } from "../ui/checkbox"
import { methodStyle } from "../../lib/request/methodColors"
import { cn } from "../../lib/utils"
import { MAX_HAR_CHARS, MAX_HAR_MB, MAX_ROWS, entryRows, filterRows, formatCount, formatMs, harFileName, pairsOf, parseHar, requestBody, responseBody, summarize, timingRows, timingTotal, uniqueRows } from "../../apiTools/harDocument"
import { curlCommand, curlScript, harCollection, hostGroups, postmanCollection } from "../../apiTools/harRequests"
import { sanitizeHar, sanitizedText } from "../../apiTools/harSanitize"
import { SENSITIVE_EXACT_NAMES, SENSITIVE_WORDS } from "../../lib/secrets/sensitiveNames"
import { downloadText } from "../../apiTools/openInGostman"
import { CodeBlock, COPIED_MS, CopyButton, DownloadButton, ErrorNote, Note, OpenInGostmanButton, TOOL_INPUT, TOOL_TEXTAREA, ToolPanel } from "./toolKit"
import { FAMILY_SERVER_ERROR, statusFamily } from "../../lib/request/httpStatus"
import { plainBytes } from "../../lib/byteUnits"

const MODES = [
  { id: "view", label: "View" },
  { id: "sanitize", label: "Sanitize" },
  { id: "curl", label: "To curl" },
  { id: "postman", label: "To Postman" },
]
const CURL_PREVIEW = 40
const PREVIEW_CHARS = 6000
const POSTMAN_PREVIEW_LINES = 200
const EXAMPLE_NAME = "example.har"

function loadSource(input, name, fromExample = false) {
  const document = parseHar(input)
  const { rows, skipped } = entryRows(document)
  return { name, document, rows, skipped, fromExample }
}

const firstApiRow = (rows) => Math.max(0, rows.findIndex((row) => row.kind === "json" && !row.isStatic))

function readFileText(file) {
  if (file.size > MAX_HAR_CHARS) return Promise.reject(new Error(`${file.name} is larger than ${MAX_HAR_MB} MB, which is more than this page reads.`))
  return file.text()
}

const statusVariant = (status) => (status === 0 ? FAMILY_SERVER_ERROR : statusFamily(status) ?? "default")

function FieldRows({ rows, empty }) {
  if (rows.length === 0) return <Note>{empty}</Note>
  return (
    <div className="overflow-x-auto rounded-md border border-border/60">
      <table className="w-full text-xs">
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-b border-border/60 align-top last:border-b-0">
              <th scope="row" className="w-1/3 min-w-32 break-all px-2 py-1 text-left font-mono font-medium text-muted-foreground">{row.name}</th>
              <td className="break-all px-2 py-1 font-mono">{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Block({ title, count, children }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="text-xs font-medium">
        {title}
        {count === undefined ? null : <span className="ml-1.5 font-normal text-muted-foreground">{count}</span>}
      </h3>
      {children}
    </section>
  )
}

function BodyView({ body, label }) {
  if (body.state !== "text") return <Note>{body.note}</Note>
  return (
    <>
      <CodeBlock code={body.text} label={label} className="max-h-72 flex-none whitespace-pre-wrap break-all" />
      {body.truncated ? <Note>Showing the first {formatCount(body.text.length)} of {formatCount(body.total)} characters.</Note> : null}
    </>
  )
}

function RequestDetail({ row }) {
  const { request } = row.entry
  return (
    <>
      <Block title="General">
        <FieldRows rows={[{ name: "Method", value: row.method }, { name: "URL", value: row.url }, { name: "HTTP version", value: String(request.httpVersion ?? "") }, { name: "Started", value: String(row.entry.startedDateTime ?? "") }]} empty="" />
      </Block>
      <Block title="Headers" count={pairsOf(request.headers).length}>
        <FieldRows rows={pairsOf(request.headers)} empty="No request headers." />
      </Block>
      <Block title="Query string" count={pairsOf(request.queryString).length}>
        <FieldRows rows={pairsOf(request.queryString)} empty="No query parameters." />
      </Block>
      <Block title="Cookies" count={pairsOf(request.cookies).length}>
        <FieldRows rows={pairsOf(request.cookies)} empty="No cookies were sent." />
      </Block>
      <Block title="Body">
        <BodyView body={requestBody(request.postData)} label="Request body" />
      </Block>
    </>
  )
}

function ResponseDetail({ row }) {
  const response = row.entry.response && typeof row.entry.response === "object" ? row.entry.response : {}
  const content = response.content && typeof response.content === "object" ? response.content : {}
  return (
    <>
      <Block title="General">
        <FieldRows rows={[{ name: "Status", value: `${row.status} ${row.statusText}`.trim() }, { name: "Type", value: row.mime || "unknown" }, { name: "Size", value: plainBytes(row.size) }, ...(response.redirectURL ? [{ name: "Redirects to", value: String(response.redirectURL) }] : [])]} empty="" />
      </Block>
      <Block title="Headers" count={pairsOf(response.headers).length}>
        <FieldRows rows={pairsOf(response.headers)} empty="No response headers." />
      </Block>
      <Block title="Cookies" count={pairsOf(response.cookies).length}>
        <FieldRows rows={pairsOf(response.cookies)} empty="The server did not set cookies." />
      </Block>
      <Block title="Body">
        <BodyView body={responseBody(content)} label="Response body" />
      </Block>
    </>
  )
}

function TimingsDetail({ row }) {
  const timings = timingRows(row.entry.timings)
  const total = timingTotal(timings)
  return (
    <Block title="Timings">
      <ul className="flex flex-col gap-1.5">
        {timings.map(({ name, value }) => (
          <li key={name} className="grid grid-cols-[5rem_1fr_5rem] items-center gap-2 text-xs">
            <span className="text-muted-foreground">{name}</span>
            <span className="h-2 rounded-sm bg-muted">
              {value !== null && name !== "ssl" && total > 0 ? <span className="block h-full rounded-sm bg-primary" style={{ width: `${Math.max(1, (value / total) * 100)}%` }} /> : null}
            </span>
            <span className="text-right font-mono">{value === null ? "n/a" : formatMs(value)}</span>
          </li>
        ))}
      </ul>
      <Note>Total for this request: {formatMs(row.time)}. The ssl time is part of connect, so it has no bar of its own.</Note>
    </Block>
  )
}

const DETAIL_TABS = [
  { id: "request", label: "Request", view: RequestDetail },
  { id: "response", label: "Response", view: ResponseDetail },
  { id: "timings", label: "Timings", view: TimingsDetail },
]

function TabStrip({ label, tabs, value, onChange }) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-1">
      {tabs.map((tab) => (
        <button key={tab.id} type="button" role="tab" aria-selected={value === tab.id} onClick={() => onChange(tab.id)} className={cn("h-7 rounded-md border px-2.5 text-xs", value === tab.id ? "border-border bg-secondary text-secondary-foreground" : "border-transparent text-muted-foreground hover:bg-accent")}>
          {tab.label}
        </button>
      ))}
    </div>
  )
}

function EntryDetail({ row }) {
  const [tab, setTab] = useState("request")
  const View = DETAIL_TABS.find((candidate) => candidate.id === tab).view
  return (
    <ToolPanel title={`${row.method} ${row.path || row.url}`} actions={<Badge variant={statusVariant(row.status)}>{row.status || "failed"}</Badge>}>
      <TabStrip label="Entry details" tabs={DETAIL_TABS} value={tab} onChange={setTab} />
      <View row={row} />
    </ToolPanel>
  )
}

function EntryTable({ rows, matching, selected, onSelect }) {
  if (rows.length === 0) return <Note>No entries match the filter.</Note>
  return (
    <>
      <div className="max-h-96 overflow-auto rounded-md border border-border/60">
        <table className="w-full min-w-[40rem] text-xs">
          <thead className="sticky top-0 bg-card text-left text-muted-foreground">
            <tr className="border-b border-border/60">
              <th scope="col" className="px-2 py-1.5 font-medium">Method</th>
              <th scope="col" className="px-2 py-1.5 font-medium">Status</th>
              <th scope="col" className="px-2 py-1.5 font-medium">URL</th>
              <th scope="col" className="px-2 py-1.5 font-medium">Type</th>
              <th scope="col" className="px-2 py-1.5 text-right font-medium">Size</th>
              <th scope="col" className="px-2 py-1.5 text-right font-medium">Time</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.index} onClick={() => onSelect(row.index)} className={cn("cursor-pointer border-b border-border/60 last:border-b-0 hover:bg-accent/50", selected === row.index && "bg-accent")}>
                <td className="px-2 py-1 font-mono font-medium" style={methodStyle(row.method.toUpperCase())}>{row.method}</td>
                <td className="px-2 py-1"><Badge variant={statusVariant(row.status)}>{row.status || "failed"}</Badge></td>
                <td className="max-w-0 w-full px-2 py-1">
                  <button type="button" aria-pressed={selected === row.index} title={row.url} onClick={() => onSelect(row.index)} className="block w-full truncate text-left font-mono">
                    <span className="text-muted-foreground">{row.host}</span>{row.path}
                  </button>
                </td>
                <td className="px-2 py-1 text-muted-foreground">{row.kind}</td>
                <td className="whitespace-nowrap px-2 py-1 text-right font-mono">{plainBytes(row.size)}</td>
                <td className="whitespace-nowrap px-2 py-1 text-right font-mono">{formatMs(row.time)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {matching > rows.length ? <Note>Showing the first {formatCount(rows.length)} of {formatCount(matching)} matching entries. Use the filter to narrow the list.</Note> : null}
    </>
  )
}

function ViewPanel({ source, matching, selected, onSelect }) {
  const visible = matching.slice(0, MAX_ROWS)
  const row = source.rows[selected]
  return (
    <>
      <ToolPanel title="Entries">
        <EntryTable rows={visible} matching={matching.length} selected={selected} onSelect={onSelect} />
      </ToolPanel>
      {row ? <EntryDetail key={row.index} row={row} /> : null}
    </>
  )
}

function SanitizePanel({ source }) {
  const [dropBodies, setDropBodies] = useState(false)
  const { document, report } = useMemo(() => sanitizeHar(source.document, { dropBodies }), [source.document, dropBodies])
  const previewIndex = Math.max(report.firstChanged, 0)
  const preview = useMemo(() => sanitizedText(document.log.entries[previewIndex] ?? {}).slice(0, PREVIEW_CHARS), [document, previewIndex])
  const download = () => downloadText(`${harFileName(source.name)}.sanitized.har`, sanitizedText(document))
  return (
    <ToolPanel title="Sanitized HAR" actions={<DownloadButton onDownload={download} label="Download .sanitized.har" />}>
      <Checkbox checked={dropBodies} onChange={(event) => setDropBodies(event.target.checked)} className="justify-start">Also drop response bodies</Checkbox>
      <p className="text-sm">
        {report.total === 0 ? "Nothing matched, so the file is unchanged." : `${formatCount(report.total)} values were replaced with REDACTED.`}
      </p>
      {report.kinds.length > 0 ? (
        <div className="overflow-x-auto rounded-md border border-border/60">
          <table className="w-full text-xs">
            <tbody>
              {report.kinds.map((kind) => (
                <tr key={kind.id} className="border-b border-border/60 align-top last:border-b-0">
                  <th scope="row" className="w-1/3 min-w-40 px-2 py-1 text-left font-medium">{kind.label}</th>
                  <td className="w-16 px-2 py-1 text-right font-mono">{formatCount(kind.count)}</td>
                  <td className="break-all px-2 py-1 font-mono text-muted-foreground">{kind.names.join(", ")}{kind.moreNames > 0 ? ` and ${kind.moreNames} more` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {report.copies.found > report.copies.checked ? <Note>Copies of secrets elsewhere in the file were checked for {formatCount(report.copies.checked)} of {formatCount(report.copies.found)} secret values, to keep this page fast on a large file.</Note> : null}
      {report.notInspected > 0 ? <Note>{formatCount(report.notInspected)} response bodies are binary (base64) and were not inspected. Tick "Also drop response bodies" if you do not need them.</Note> : null}
      {report.tooDeep > 0 ? <Note>{formatCount(report.tooDeep)} parts nested more than 100 levels deep were replaced with REDACTED.</Note> : null}
      <Block title={`Entry ${previewIndex + 1} after sanitizing`}>
        <CodeBlock code={preview} label="Sanitized entry preview" className="max-h-72 flex-none whitespace-pre-wrap break-all" />
      </Block>
      <Note>The sanitized file always has every entry, whatever the filter says. Read it before you send it: a value with a harmless name and no token shape, such as a person's name or an address inside a body, is not recognised as secret. Names are matched against Gostman's word list ({SENSITIVE_WORDS.join(", ")}) plus these exact names: {SENSITIVE_EXACT_NAMES.join(", ")}. A JSON body is rewritten only when something in it was replaced.</Note>
    </ToolPanel>
  )
}

function LazyCopyButton({ text, label, disabled }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(text())
    setCopied(true)
    setTimeout(() => setCopied(false), COPIED_MS)
  }
  return (
    <Button variant="outline" size="sm" onClick={copy} disabled={disabled}>
      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      {copied ? "Copied" : label}
    </Button>
  )
}

function CurlPanel({ rows, options, base }) {
  const shown = useMemo(() => rows.slice(0, CURL_PREVIEW).map((row) => ({ row, command: curlCommand(row, options) })), [rows, options])
  const script = () => `#!/bin/sh\n\n${curlScript(rows, options)}\n`
  return (
    <ToolPanel
      title={`${formatCount(rows.length)} curl ${rows.length === 1 ? "command" : "commands"}`}
      actions={(
        <>
          <LazyCopyButton text={script} label="Copy all as a script" disabled={rows.length === 0} />
          <DownloadButton onDownload={() => downloadText(`${base}.curl.sh`, script(), "text/x-shellscript")} label="Download .sh" disabled={rows.length === 0} />
        </>
      )}
    >
      {rows.length === 0 ? <Note>No entries to convert. Change the filter or load a HAR file.</Note> : null}
      <ul className="flex flex-col gap-3">
        {shown.map(({ row, command }) => (
          <li key={row.index} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-xs text-muted-foreground">{row.method} {row.host}{row.path}</span>
              <CopyButton text={command} label="Copy" />
            </div>
            <CodeBlock code={command} label={`curl for ${row.method} ${row.path}`} className="flex-none whitespace-pre-wrap break-all" />
          </li>
        ))}
      </ul>
      {rows.length > CURL_PREVIEW ? <Note>Showing the first {CURL_PREVIEW} of {formatCount(rows.length)} commands. Copy all and Download include every one.</Note> : null}
      <Note>Headers that curl sets itself (Host, Content-Length, Connection) and HTTP/2 pseudo-headers such as :authority are left out. A request that sent Accept-Encoding gets --compressed instead. For another language, use the <a className="underline" href="/tools/curl-converter">curl converter</a>.</Note>
    </ToolPanel>
  )
}

function PostmanPanel({ rows, options, base }) {
  const { groups, unreadable } = useMemo(() => hostGroups(rows), [rows])
  const lines = useMemo(() => groups.flatMap((group) => [`${group.host}/`, ...group.names.map((name) => `  ${name}`)]).slice(0, POSTMAN_PREVIEW_LINES), [groups])
  const count = groups.reduce((sum, group) => sum + group.names.length, 0)
  const download = () => downloadText(`${base}.postman_collection.json`, JSON.stringify(postmanCollection(rows, { name: base, ...options }).collection, null, 2))
  return (
    <ToolPanel title="Postman collection v2.1" actions={<DownloadButton onDownload={download} label="Download collection" disabled={count === 0} />}>
      <p className="text-sm">{formatCount(count)} {count === 1 ? "request" : "requests"} in {formatCount(groups.length)} {groups.length === 1 ? "folder" : "folders"}, one per host, inside a collection named {base}.</p>
      {count === 0 ? <Note>No entries to convert. Change the filter or load a HAR file.</Note> : <CodeBlock code={lines.join("\n")} label="Collection contents" className="max-h-72 flex-none" />}
      {unreadable > 0 ? <Note>{formatCount(unreadable)} entries were skipped because their address could not be read.</Note> : null}
      <Note>Requests keep their headers, including Authorization. Use the sanitizer first if you will share the file. Cookie headers are left out unless you tick Include Cookie headers, and a multipart upload keeps the file name but not the file.</Note>
    </ToolPanel>
  )
}

function SourceBar({ source, onLoad, onReset, busy }) {
  const input = useRef(null)
  const paste = useRef(null)
  const [error, setError] = useState("")
  const attempt = async (read, name) => {
    setError("")
    try {
      await onLoad(await read(), name)
    } catch (failure) {
      setError(failure.message)
    }
  }
  const pick = (event) => {
    const [file] = event.target.files
    event.target.value = ""
    if (file) attempt(() => readFileText(file), file.name)
  }
  const drop = (event) => {
    event.preventDefault()
    const [file] = event.dataTransfer.files
    if (file) attempt(() => readFileText(file), file.name)
  }
  return (
    <ToolPanel
      title="HAR file"
      actions={(
        <>
          <Button variant="outline" size="sm" onClick={() => input.current.click()} disabled={busy}>
            <FileUp aria-hidden="true" />
            Open a .har file
          </Button>
          {source.fromExample ? null : (
            <Button variant="outline" size="sm" onClick={onReset}>
              <RotateCcw aria-hidden="true" />
              Load the example
            </Button>
          )}
          <input ref={input} type="file" accept=".har,.json,application/json" onChange={pick} className="hidden" aria-label="HAR file" />
        </>
      )}
    >
      <div onDragOver={(event) => event.preventDefault()} onDrop={drop} className="flex flex-col gap-2 rounded-md border border-dashed border-border px-3 py-2">
        <p className="text-xs">
          <span className="font-medium">{source.name}</span>
          <span className="text-muted-foreground"> · {formatCount(source.rows.length)} entries{source.skipped > 0 ? `, ${formatCount(source.skipped)} skipped because they had no request` : ""}</span>
        </p>
        <Note>{source.fromExample ? "This is a small example. Drop your own .har file here, or use Open a .har file." : "Drop another .har file here to replace this one."} It is read in your browser. Nothing is uploaded.</Note>
      </div>
      <details className="text-xs">
        <summary className="cursor-pointer text-muted-foreground">Paste HAR text instead</summary>
        <div className="mt-2 flex flex-col gap-2">
          <label className="sr-only" htmlFor="har-paste">HAR text</label>
          <textarea id="har-paste" ref={paste} rows={5} className={TOOL_TEXTAREA} placeholder='{"log": {"version": "1.2", "entries": [...]}}' defaultValue="" />
          <div>
            <Button variant="outline" size="sm" onClick={() => attempt(async () => paste.current.value, "pasted.har")}>Load pasted HAR</Button>
          </div>
        </div>
      </details>
      <ErrorNote message={error} />
    </ToolPanel>
  )
}

function Filters({ text, onText, hideStatic, onHideStatic, includeCookies, onIncludeCookies }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="min-w-48 flex-1">
        <label className="sr-only" htmlFor="har-filter">Filter entries</label>
        <input id="har-filter" type="search" value={text} onChange={(event) => onText(event.target.value)} placeholder="Filter by method, status, URL or type" className={TOOL_INPUT} />
      </div>
      <Checkbox checked={hideStatic} onChange={(event) => onHideStatic(event.target.checked)}>Hide static assets</Checkbox>
      <Checkbox checked={includeCookies} onChange={(event) => onIncludeCookies(event.target.checked)}>Include Cookie headers</Checkbox>
    </div>
  )
}

function SummaryLine({ summary }) {
  return (
    <p className="text-xs text-muted-foreground">
      {formatCount(summary.entries)} entries · {plainBytes(summary.size)} transferred · {formatMs(summary.time)} from first request to last response · {formatCount(summary.failed)} {summary.failed === 1 ? "error" : "errors"} (status 0 or 400 and up)
    </p>
  )
}

function OpenPanel({ rows, duplicates, includeCookies, name }) {
  const build = async () => {
    const { requests, folders } = harCollection(rows, { name, includeCookies })
    return { requests, folders }
  }
  return (
    <div className="flex flex-col gap-2">
      <OpenInGostmanButton build={build} disabled={rows.length === 0} />
      <Note>
        Opens {formatCount(rows.length)} {rows.length === 1 ? "request" : "requests"} from the filtered list, one folder per host{duplicates > 0 ? `, with ${formatCount(duplicates)} repeated ${duplicates === 1 ? "request" : "requests"} left out` : ""}. The link is encrypted and its key sits after the # sign, which browsers never send to a server. A collection too big for a link is downloaded as a file instead.
      </Note>
    </div>
  )
}

export function HarTool({ mode = "view", example }) {
  const [source, setSource] = useState(() => loadSource(example, EXAMPLE_NAME, true))
  const [active, setActive] = useState(mode)
  const [text, setText] = useState("")
  const [hideStatic, setHideStatic] = useState(false)
  const [includeCookies, setIncludeCookies] = useState(false)
  const [selected, setSelected] = useState(() => firstApiRow(source.rows))
  const [busy, setBusy] = useState(false)
  const deferredText = useDeferredValue(text)

  const matching = useMemo(() => filterRows(source.rows, { text: deferredText, hideStatic }), [source.rows, deferredText, hideStatic])
  const unique = useMemo(() => uniqueRows(matching), [matching])
  const summary = useMemo(() => summarize(source.rows), [source.rows])
  const options = useMemo(() => ({ includeCookies }), [includeCookies])
  const base = harFileName(source.name)

  const load = async (input, name) => {
    setBusy(true)
    await new Promise((resolve) => setTimeout(resolve, 0))
    try {
      const next = loadSource(input, name)
      setSource(next)
      setSelected(firstApiRow(next.rows))
    } finally {
      setBusy(false)
    }
  }
  const reset = () => {
    const next = loadSource(example, EXAMPLE_NAME, true)
    setSource(next)
    setSelected(firstApiRow(next.rows))
  }

  return (
    <div className="flex flex-col gap-4">
      <SourceBar source={source} onLoad={load} onReset={reset} busy={busy} />
      <SummaryLine summary={summary} />
      <TabStrip label="HAR tool" tabs={MODES} value={active} onChange={setActive} />
      <Filters text={text} onText={setText} hideStatic={hideStatic} onHideStatic={setHideStatic} includeCookies={includeCookies} onIncludeCookies={setIncludeCookies} />
      {active === "view" ? <ViewPanel source={source} matching={matching} selected={selected} onSelect={setSelected} /> : null}
      {active === "sanitize" ? <SanitizePanel source={source} /> : null}
      {active === "curl" ? <CurlPanel rows={unique.rows} options={options} base={base} /> : null}
      {active === "postman" ? <PostmanPanel rows={unique.rows} options={options} base={base} /> : null}
      <OpenPanel rows={unique.rows} duplicates={unique.duplicates} includeCookies={includeCookies} name={base} />
    </div>
  )
}
