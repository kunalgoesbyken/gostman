import { useRef, useState } from "react"
import { Check, Copy, Download, ExternalLink, Upload } from "lucide-react"
import { Button } from "../ui/button"
import { CONTROL_BASE } from "../ui/input"
import { cn } from "../../lib/utils"
import { blankTab, openInGostman } from "../../apiTools/openInGostman"

const COPIED_MS = 1500

export const TOOL_TEXTAREA = cn(CONTROL_BASE, "block w-full resize-y py-2 font-mono text-xs leading-relaxed")
export const TOOL_INPUT = cn(CONTROL_BASE, "h-8 w-full font-mono text-xs")
export const TOOL_SELECT = cn(CONTROL_BASE, "h-8 w-auto pr-8 text-xs")

export function ToolPanel({ title, actions, children, className }) {
  return (
    <section className={cn("landing-frame flex min-w-0 flex-col bg-card", className)}>
      <header className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b border-border/60 px-3 py-1.5">
        <h2 className="text-sm font-medium">{title}</h2>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">{children}</div>
    </section>
  )
}

export function CopyButton({ text, label = "Copy" }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), COPIED_MS)
  }
  return (
    <Button variant="outline" size="sm" onClick={copy} disabled={!text}>
      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      {copied ? "Copied" : label}
    </Button>
  )
}

export function DownloadButton({ onDownload, label = "Download", disabled }) {
  return (
    <Button variant="outline" size="sm" onClick={onDownload} disabled={disabled}>
      <Download aria-hidden="true" />
      {label}
    </Button>
  )
}

export function CodeBlock({ code, label, className }) {
  return (
    <pre aria-label={label} tabIndex={0} className={cn("min-h-0 flex-1 overflow-auto rounded-md border border-border/60 bg-background p-3 font-mono text-xs leading-relaxed", className)}>
      <code>{code}</code>
    </pre>
  )
}

export function ErrorNote({ message }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-foreground">
      {message}
    </p>
  )
}

export function Note({ children }) {
  return <p className="text-xs leading-relaxed text-muted-foreground">{children}</p>
}

export function OpenInGostmanButton({ build, disabled, label = "Open in Gostman" }) {
  const [state, setState] = useState({ busy: false, note: "", error: "", link: "" })
  const open = async () => {
    const tab = blankTab()
    setState({ busy: true, note: "", error: "", link: "" })
    try {
      const { requests, folders = [] } = await build()
      const result = await openInGostman(requests, folders, tab)
      if (result.opened) setState({ busy: false, note: "", error: "", link: "" })
      else if (result.link) setState({ busy: false, note: "Your browser blocked the new tab. Use this link instead:", error: "", link: result.link })
      else setState({ busy: false, error: "", link: "", note: "Too large for a link, so it was downloaded as gostman-collection.json. Import that file in Gostman." })
    } catch (error) {
      tab?.close()
      setState({ busy: false, note: "", error: error.message, link: "" })
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <div>
        <Button onClick={open} disabled={disabled || state.busy}>
          <ExternalLink aria-hidden="true" />
          {state.busy ? "Opening…" : label}
        </Button>
      </div>
      {state.note ? <Note>{state.note}</Note> : null}
      {state.link ? (
        <a href={state.link} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-primary underline underline-offset-2">
          Open in Gostman
        </a>
      ) : null}
      <ErrorNote message={state.error} />
    </div>
  )
}

export function FilePicker({ accept, onText, label = "Open a file" }) {
  const input = useRef(null)
  const read = async (event) => {
    const [file] = event.target.files
    event.target.value = ""
    if (file) onText(await file.text(), file.name)
  }
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => input.current.click()}>
        <Upload aria-hidden="true" />
        {label}
      </Button>
      <input ref={input} type="file" accept={accept} onChange={read} className="hidden" />
    </>
  )
}

export function useDroppedText(onText) {
  const [over, setOver] = useState(false)
  return {
    over,
    handlers: {
      onDragOver: (event) => {
        event.preventDefault()
        setOver(true)
      },
      onDragLeave: () => setOver(false),
      onDrop: async (event) => {
        event.preventDefault()
        setOver(false)
        const [file] = event.dataTransfer.files
        if (file) onText(await file.text(), file.name)
      },
    },
  }
}
