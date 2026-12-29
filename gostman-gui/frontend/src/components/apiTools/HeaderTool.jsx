import { useMemo, useState } from "react"
import { toEngineRequest } from "../../lib/request/request"
import { askEngine } from "../../apiTools/engine"
import { cookieLines, parseCookies, LEVEL_INFO, LEVEL_REJECT, LEVEL_WARN as COOKIE_WARN, SOURCE_COOKIE } from "../../apiTools/cookiesParse"
import { LEVEL_GOOD, LEVEL_INFO as CHECK_INFO, LEVEL_MISSING, LEVEL_WARN, cachingSummary, corsSummary, securityChecks } from "../../apiTools/headersChecks"
import { meaningOf } from "../../apiTools/headersNotes"
import { KIND_REQUEST, KIND_RESPONSE, headersFromEngine, headersToText, parseHeaderBlock } from "../../apiTools/headersParse"
import { looksLikeRequest, requestForUrl, requestFromHeaders } from "../../apiTools/headersRequest"
import { Badge } from "../ui/badge"
import { Button } from "../ui/button"
import { SITE_HOST } from "../../lib/siteLinks"
import { CopyButton, ErrorNote, Note, OpenInGostmanButton, TOOL_INPUT, TOOL_TEXTAREA, ToolPanel } from "./toolKit"

const MODE_HEADERS = "headers"
const MODE_COOKIES = "cookies"
const MAX_SHOWN_WARNINGS = 5

const FAILURES = new Map([
  ["blocked", "Gostman's engine does not send requests to private or local addresses, so it cannot check that URL."],
  ["network", "The engine could not reach that address. Check the URL and that the site is online."],
  ["timeout", "The site took too long to answer. The engine waits up to 30 seconds."],
  ["config", "That URL could not be used. Enter a full address that starts with https://."],
])

const CHECK_BADGES = {
  [LEVEL_GOOD]: { variant: "success", label: "OK" },
  [LEVEL_WARN]: { variant: "clientError", label: "Warning" },
  [LEVEL_MISSING]: { variant: "serverError", label: "Missing" },
  [CHECK_INFO]: { variant: "default", label: "Note" },
}

const COOKIE_BADGES = {
  [LEVEL_REJECT]: { variant: "serverError", label: "Rejected" },
  [COOKIE_WARN]: { variant: "clientError", label: "Warning" },
  [LEVEL_INFO]: { variant: "default", label: "Note" },
}

const failureMessage = (error) => FAILURES.get(error.message) || error.message

const httpsUrlOf = (text) => {
  try {
    const url = new URL(text.trim())
    return url.protocol === "https:" ? url.href : ""
  } catch {
    return ""
  }
}

async function fetchHeaders(url) {
  const request = requestForUrl(url)
  const response = await askEngine("", toEngineRequest(request, "{}"))
  return { headers: headersFromEngine(response.headers || []), status: response.status, finalUrl: response.url, durationMs: response.durationMs }
}

function ModeSwitch({ mode, onChange }) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Tool mode">
      <Button variant="outline" size="sm" aria-pressed={mode === MODE_HEADERS} onClick={() => onChange(MODE_HEADERS)}>HTTP headers</Button>
      <Button variant="outline" size="sm" aria-pressed={mode === MODE_COOKIES} onClick={() => onChange(MODE_COOKIES)}>Cookies</Button>
    </div>
  )
}

function CheckList({ title, items }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</h3>
      <ul className="flex flex-col gap-2">
        {items.map((entry) => {
          const badge = CHECK_BADGES[entry.level]
          return (
            <li key={`${entry.title}-${entry.level}`} className="flex items-start gap-2 text-xs leading-relaxed">
              <Badge variant={badge.variant} className="mt-0.5 w-16 justify-center">{badge.label}</Badge>
              <span className="min-w-0 break-words"><span className="font-medium text-foreground">{entry.title}.</span> <span className="text-muted-foreground">{entry.detail}</span></span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function HeaderTable({ headers }) {
  return (
    <div className="overflow-x-auto rounded-md border border-border/60">
      <table className="w-full min-w-[40rem] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-border/60 bg-muted/40 text-muted-foreground">
            <th scope="col" className="w-1/4 px-3 py-2 font-medium">Name</th>
            <th scope="col" className="w-5/12 px-3 py-2 font-medium">Value</th>
            <th scope="col" className="px-3 py-2 font-medium">What it means</th>
          </tr>
        </thead>
        <tbody>
          {headers.map((header, index) => (
            <tr key={`${header.name}-${index}`} className="border-b border-border/40 align-top last:border-b-0">
              <th scope="row" className="break-all px-3 py-2 font-mono font-medium">{header.name}</th>
              <td className="break-all px-3 py-2 font-mono">{header.value}</td>
              <td className="px-3 py-2 text-muted-foreground">{meaningOf(header.name)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function kindNote(kind, forced) {
  if (forced || kind === KIND_RESPONSE) return ""
  if (kind === KIND_REQUEST) return "These look like request headers, so the response checks are skipped."
  return "Could not tell if these are request or response headers, so the response checks treat them as a response."
}

function ResponseChecks({ headers }) {
  const groups = useMemo(() => [
    ["Security headers", securityChecks(headers)],
    ["Caching", cachingSummary(headers)],
    ["CORS", corsSummary(headers)],
  ], [headers])
  return (
    <div className="flex flex-col gap-4">
      {groups.map(([title, items]) => <CheckList key={title} title={title} items={items} />)}
    </div>
  )
}

function WarningList({ warnings }) {
  if (warnings.length === 0) return null
  const shown = warnings.slice(0, MAX_SHOWN_WARNINGS)
  return (
    <ul className="flex flex-col gap-1">
      {shown.map((warning) => <li key={warning}><Note>{warning}</Note></li>)}
      {warnings.length > shown.length ? <li><Note>{`and ${warnings.length - shown.length} more.`}</Note></li> : null}
    </ul>
  )
}

function UrlCheck({ url, onUrl, onCheck, busy, error, summary }) {
  const valid = httpsUrlOf(url) !== ""
  return (
    <div className="flex flex-col gap-2 border-t border-border/60 pt-3">
      <label className="text-xs font-medium" htmlFor="header-url">Check a URL</label>
      <div className="flex flex-wrap items-center gap-2">
        <input id="header-url" type="url" inputMode="url" value={url} onChange={(event) => onUrl(event.target.value)} placeholder="https://example.com" className={`${TOOL_INPUT} min-w-0 flex-1`} />
        <Button size="sm" onClick={onCheck} disabled={!valid || busy}>{busy ? "Checking…" : "Check"}</Button>
      </div>
      <ErrorNote message={error} />
      {summary ? <Note>{summary}</Note> : null}
      <Note>{`Check a URL sends one GET request from Gostman's stateless engine function on ${SITE_HOST}. Nothing is stored, and private addresses are blocked there. Pasted headers never leave your browser.`}</Note>
      <OpenInGostmanButton label="Open this URL in Gostman" disabled={!valid} build={async () => ({ requests: [requestForUrl(httpsUrlOf(url))] })} />
    </div>
  )
}

function HeadersMode({ text, onText, onParseCookies }) {
  const [url, setUrl] = useState("")
  const [checkState, setCheckState] = useState({ busy: false, error: "", summary: "", forced: false })
  const parsed = useMemo(() => parseHeaderBlock(text), [text])
  const hasCookies = parsed.headers.some((header) => ["set-cookie", "cookie"].includes(header.name.toLowerCase()))

  const edit = (value) => {
    setCheckState((current) => ({ ...current, forced: false }))
    onText(value)
  }

  const check = async () => {
    setCheckState({ busy: true, error: "", summary: "", forced: false })
    try {
      const result = await fetchHeaders(httpsUrlOf(url))
      onText(headersToText(result.headers))
      const moved = result.finalUrl && result.finalUrl !== httpsUrlOf(url) ? ` after redirects to ${result.finalUrl}` : ""
      setCheckState({ busy: false, error: "", forced: true, summary: `Answer: ${result.status}${moved}, in ${result.durationMs} ms. The engine's HTTP client reports header names in a standard form and in no fixed order, so the list is sorted by name. The engine sent its own default request headers, so a site may answer a browser differently.` })
    } catch (failure) {
      setCheckState({ busy: false, error: failureMessage(failure), summary: "", forced: false })
    }
  }

  const note = parsed.headers.length > 0 ? kindNote(parsed.kind, checkState.forced) : ""
  const showChecks = parsed.headers.length > 0 && (checkState.forced || parsed.kind !== KIND_REQUEST)
  const extra = [
    parsed.status ? `Status line: HTTP/${parsed.status.version} ${parsed.status.code} ${parsed.status.reason}`.trim() : "",
    parsed.requestLine ? `Request line: ${parsed.requestLine.method} ${parsed.requestLine.target}` : "",
    parsed.responseCount > 1 ? `${parsed.responseCount} responses found (a redirect chain). Showing the last one.` : "",
    parsed.ignoredLines > 0 ? `${parsed.ignoredLines} lines after the blank line (the body) were ignored.` : "",
  ].filter(Boolean)

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <ToolPanel title="Paste headers" actions={<CopyButton text={text} label="Copy" />}>
          <label className="sr-only" htmlFor="header-input">HTTP headers</label>
          <textarea id="header-input" value={text} readOnly={checkState.busy} onChange={(event) => edit(event.target.value)} rows={14} spellCheck={false} className={TOOL_TEXTAREA} placeholder={"HTTP/1.1 200 OK\nContent-Type: application/json\nCache-Control: max-age=60"} />
          <ErrorNote message={parsed.error} />
          <WarningList warnings={parsed.warnings} />
          <Note>Works with curl -i or -I output, DevTools name: value lines, and a request or status line first. Pasted headers are read in your browser and are not uploaded.</Note>
          <div className="flex flex-wrap items-start gap-3">
            <OpenInGostmanButton label="Open request in Gostman" disabled={!looksLikeRequest(parsed)} build={async () => ({ requests: [requestFromHeaders(parsed)] })} />
            {hasCookies ? <Button variant="outline" size="sm" onClick={() => onParseCookies(cookieLines(parsed.headers))}>Parse the cookies</Button> : null}
          </div>
          <Note>Open request in Gostman works when the block looks like request headers. It leaves out Host, Content-Length, hop-by-hop and HTTP/2 pseudo headers.</Note>
          <UrlCheck url={url} onUrl={setUrl} onCheck={check} busy={checkState.busy} error={checkState.error} summary={checkState.summary} />
        </ToolPanel>
        <ToolPanel title="Checks">
          {parsed.headers.length === 0 ? <Note>Paste a header block to see the checks.</Note> : null}
          {extra.map((line) => <Note key={line}>{line}</Note>)}
          {note ? <Note>{note}</Note> : null}
          {showChecks ? <ResponseChecks headers={parsed.headers} /> : null}
        </ToolPanel>
      </div>
      {parsed.headers.length > 0 ? (
        <ToolPanel title={`Headers (${parsed.headers.length})`}>
          <HeaderTable headers={parsed.headers} />
        </ToolPanel>
      ) : null}
    </div>
  )
}

const SAME_SITE_MEANING = {
  strict: "Only sent with same-site requests.",
  lax: "Sent with same-site requests and with cross-site top-level navigations that use a safe method such as GET.",
  none: "Sent with same-site and cross-site requests. Needs Secure.",
}

const yesNo = (flag, yes, no) => (flag ? `Yes. ${yes}` : `No. ${no}`)

function domainText(domain) {
  return domain === null ? "Not set. The cookie is host-only: sent only to the exact host that set it." : `${domain}. Sent to that domain and its subdomains.`
}

function cookieRows(cookie) {
  if (cookie.source === SOURCE_COOKIE) return []
  const lifetime = [
    cookie.maxAge === null ? "" : `Max-Age=${cookie.maxAge}`,
    cookie.expires === null ? "" : `Expires=${new Date(cookie.expires).toISOString().replace(".000Z", "Z")}`,
  ].filter(Boolean).join("  ")
  return [
    ["Domain", domainText(cookie.domain)],
    ["Path", cookie.path === null ? "Not set. The directory of the URL that set the cookie." : cookie.path],
    ["Expires / Max-Age", lifetime || "Not set."],
    ["Effective expiry", cookie.expiry.text],
    ["Secure", yesNo(cookie.secure, "Only sent over https (and to localhost).", "Also sent over plain http.")],
    ["HttpOnly", yesNo(cookie.httpOnly, "JavaScript cannot read it through document.cookie.", "JavaScript on the page can read it.")],
    ["SameSite", cookie.sameSite.value === "" ? cookie.sameSite.note : `${cookie.sameSiteRaw}. ${SAME_SITE_MEANING[cookie.sameSite.value]}`],
    ["Partitioned", yesNo(cookie.partitioned, "Stored separately for each top-level site (CHIPS).", "Shared across all top-level sites.")],
    ...(cookie.other.length > 0 ? [["Other attributes", cookie.other.map((attribute) => (attribute.value ? `${attribute.name}=${attribute.value}` : attribute.name)).join("; ")]] : []),
  ]
}

function CookieCard({ cookie, index }) {
  const rows = [
    ["Name", cookie.name === "" ? "(empty)" : cookie.name],
    ["Value", cookie.value === "" ? "(empty)" : cookie.value],
    ...(cookie.decoded === null ? [] : [["URL-decoded value", cookie.decoded]]),
    ["Size", `${cookie.size} bytes for name and value together (limit 4096).`],
    ...cookieRows(cookie),
  ]
  return (
    <ToolPanel title={`${index + 1}. ${cookie.name === "" ? "(no name)" : cookie.name}`} actions={<Badge variant="outline">{cookie.source === SOURCE_COOKIE ? "Cookie header" : "Set-Cookie"}</Badge>}>
      <dl className="grid gap-x-4 gap-y-2 text-xs sm:grid-cols-[10rem_1fr]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="font-medium text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-all font-mono">{value}</dd>
          </div>
        ))}
      </dl>
      {cookie.jwt ? <Note>This value looks like a JWT. <a className="underline" href="/tools/jwt-decoder">Decode it with the JWT decoder</a>.</Note> : null}
      {cookie.problems.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {cookie.problems.map((entry) => {
            const badge = COOKIE_BADGES[entry.level]
            return (
              <li key={entry.text} className="flex items-start gap-2 text-xs leading-relaxed">
                <Badge variant={badge.variant} className="mt-0.5 w-16 justify-center">{badge.label}</Badge>
                <span className="min-w-0 break-words text-muted-foreground">{entry.text}</span>
              </li>
            )
          })}
        </ul>
      ) : null}
    </ToolPanel>
  )
}

function CookiesMode({ text, onText }) {
  const parsed = useMemo(() => parseCookies(text), [text])
  return (
    <div className="flex flex-col gap-4">
      <ToolPanel title="Paste cookies" actions={<CopyButton text={text} label="Copy" />}>
        <label className="sr-only" htmlFor="cookie-input">Set-Cookie or Cookie lines</label>
        <textarea id="cookie-input" value={text} onChange={(event) => onText(event.target.value)} rows={8} spellCheck={false} className={TOOL_TEXTAREA} placeholder="Set-Cookie: id=a3fWa; Max-Age=3600; Secure; HttpOnly; SameSite=Lax" />
        <ErrorNote message={parsed.error} />
        {parsed.notes.map((line) => <Note key={line}>{line}</Note>)}
        <Note>One Set-Cookie per line, with or without the Set-Cookie: prefix, or one Cookie: request header. Cookies are read in your browser and are not uploaded.</Note>
      </ToolPanel>
      {parsed.cookies.length === 0 && !parsed.error ? <Note>Paste a cookie to see its parts.</Note> : null}
      {parsed.cookies.map((cookie, index) => <CookieCard key={`${cookie.name}-${index}`} cookie={cookie} index={index} />)}
    </div>
  )
}

export function HeaderTool({ mode = MODE_HEADERS, example = {} }) {
  const [active, setActive] = useState(mode === MODE_COOKIES ? MODE_COOKIES : MODE_HEADERS)
  const [headerText, setHeaderText] = useState(example.headers || "")
  const [cookieText, setCookieText] = useState(example.cookies || "")

  const parseCookiesOf = (lines) => {
    setCookieText(lines)
    setActive(MODE_COOKIES)
  }

  return (
    <div className="flex flex-col gap-4">
      <ModeSwitch mode={active} onChange={setActive} />
      {active === MODE_HEADERS ? <HeadersMode text={headerText} onText={setHeaderText} onParseCookies={parseCookiesOf} /> : <CookiesMode text={cookieText} onText={setCookieText} />}
    </div>
  )
}
