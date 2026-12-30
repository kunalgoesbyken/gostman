import { useState } from "react"
import { Button } from "../ui/button"
import { Checkbox } from "../ui/checkbox"
import { Input } from "../ui/input"
import DOCS_LIMITS from "../../../../../cmd/gostman/docs_limits.json"
import { EXPORT_TEXT } from "../../lib/data/importText"
import { useFilePicker } from "../../hooks/useFilePicker"

export const DEFAULT_DOCS_OPTIONS = { title: "", includeExamples: true, playground: false, accent: "", logo: "" }

const readAsDataUrl = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result))
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(file)
})

export function DocsOptions({ options, onChange }) {
  const update = (patch) => onChange({ ...options, ...patch })
  const [logoProblem, setLogoProblem] = useState("")

  const picker = useFilePicker(async (file) => {
    if (file.size > DOCS_LIMITS.logoBytes) return setLogoProblem(EXPORT_TEXT.docs.logoTooLarge)
    setLogoProblem("")
    update({ logo: await readAsDataUrl(file) })
  }, { accept: "image/png,image/jpeg,image/gif,image/webp,image/svg+xml" })

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-3">
      <Input
        value={options.title}
        onChange={(event) => update({ title: event.target.value })}
        placeholder={EXPORT_TEXT.docs.titlePlaceholder}
        aria-label={EXPORT_TEXT.docs.titleLabel}
        className="min-w-48 flex-1"
      />
      <Input
        value={options.accent}
        onChange={(event) => update({ accent: event.target.value })}
        placeholder={EXPORT_TEXT.docs.accentPlaceholder}
        aria-label={EXPORT_TEXT.docs.accentLabel}
        className="w-48"
      />
      {picker.input}
      <Button size="sm" variant="outline" onClick={() => (options.logo ? update({ logo: "" }) : picker.open())}>
        {options.logo ? EXPORT_TEXT.docs.logoRemove : EXPORT_TEXT.docs.logoChoose}
      </Button>
      {logoProblem && <span role="alert" className="text-xs text-destructive">{logoProblem}</span>}
      <Checkbox checked={options.includeExamples} onChange={(event) => update({ includeExamples: event.target.checked })}>
        {EXPORT_TEXT.docs.includeExamples}
      </Checkbox>
      <Checkbox checked={options.playground} onChange={(event) => update({ playground: event.target.checked })}>
        {EXPORT_TEXT.docs.playground}
      </Checkbox>
    </div>
  )
}
