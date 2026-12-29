import { useEffect, useMemo, useRef, useState } from "react"
import { SNIPPET_LANGUAGES, generateAllSnippets } from "../../lib/codegen/codeGenerator"
import { toEngineRequest } from "../../lib/request/request"
import { askEngine } from "../../apiTools/engine"
import { savedRequest } from "../../apiTools/requests"
import { cn } from "../../lib/utils"
import { CodeBlock, CopyButton, ErrorNote, Note, OpenInGostmanButton, TOOL_SELECT, TOOL_TEXTAREA, ToolPanel } from "./toolKit"

const PARSE_DELAY_MS = 350
const SOURCE_ID = "curl"
const DEFAULT_LANGUAGE = "python"
const TARGETS = SNIPPET_LANGUAGES.filter(({ id }) => id !== SOURCE_ID)
const NO_RESULT = { request: null, snippets: {} }
const labelOf = (id) => TARGETS.find((language) => language.id === id)?.label ?? id

async function parseCommand(command) {
  const { request } = await askEngine("curl=1", { command })
  const parsed = savedRequest(request)
  const { prepared } = await askEngine("prepare=1", toEngineRequest(parsed, "{}"))
  return { request: parsed, snippets: generateAllSnippets(prepared) }
}

function LanguagePicker({ featured, value, onChange }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {featured.length > 1
        ? featured.map((id) => (
          <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className={cn("h-7 rounded-md border border-border px-2.5 text-xs", value === id ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-accent")}>
            {labelOf(id)}
          </button>
        ))
        : null}
      <label className="sr-only" htmlFor="curl-language">Language</label>
      <select id="curl-language" value={value} onChange={(event) => onChange(event.target.value)} className={TOOL_SELECT}>
        {TARGETS.map((language) => (
          <option key={language.id} value={language.id}>{language.label}</option>
        ))}
      </select>
    </div>
  )
}

export function CurlTool({ languages = [], example }) {
  const initial = useMemo(() => generateAllSnippets(example), [example])
  const [command, setCommand] = useState(initial.curl)
  const [language, setLanguage] = useState(languages[0] || DEFAULT_LANGUAGE)
  const [result, setResult] = useState({ request: null, snippets: initial })
  const [error, setError] = useState("")
  const [settled, setSettled] = useState(initial.curl)
  const edited = useRef(false)
  const busy = command.trim() !== "" && command !== settled

  useEffect(() => {
    if (!edited.current || !command.trim()) return undefined
    let isStale = false
    const timer = setTimeout(async () => {
      try {
        const parsed = await parseCommand(command)
        if (isStale) return
        setResult(parsed)
        setError("")
      } catch (failure) {
        if (isStale) return
        setResult(NO_RESULT)
        setError(failure.message)
      } finally {
        if (!isStale) setSettled(command)
      }
    }, PARSE_DELAY_MS)
    return () => {
      isStale = true
      clearTimeout(timer)
    }
  }, [command])

  const edit = (text) => {
    edited.current = true
    setCommand(text)
    if (!text.trim()) {
      setError("")
      setResult(NO_RESULT)
      setSettled(text)
    }
  }

  const build = async () => {
    const request = result.request && !busy ? result.request : (await parseCommand(command)).request
    return { requests: [request] }
  }

  const code = result.snippets[language] || ""

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ToolPanel title="curl command" actions={<OpenInGostmanButton build={build} disabled={!command.trim()} />}>
        <label className="sr-only" htmlFor="curl-command">curl command</label>
        <textarea id="curl-command" value={command} onChange={(event) => edit(event.target.value)} rows={12} className={TOOL_TEXTAREA} placeholder="curl https://api.example.com -H 'Accept: application/json'" />
        <ErrorNote message={error} />
        <Note>Parsed by Gostman's Go engine on a stateless function. Nothing is stored.</Note>
      </ToolPanel>
      <ToolPanel title={labelOf(language)} actions={<CopyButton text={code} />}>
        <LanguagePicker featured={languages} value={language} onChange={setLanguage} />
        <CodeBlock code={busy ? code : code || "Paste a curl command to see the code."} label={`${labelOf(language)} code`} className={cn("min-h-64", busy && "opacity-60")} />
      </ToolPanel>
    </div>
  )
}
