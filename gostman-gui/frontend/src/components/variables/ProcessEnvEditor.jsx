import { useMemo, useState } from "react"
import { Input } from "../ui/input"
import { EnvironmentTable, READ_ONLY_FEATURES } from "./EnvironmentTable"
import { SearchField } from "../sidebar/SearchField"
import { ENVIRONMENT_TEXT as TEXT } from "../../lib/variables/environmentText"
import { dotEnvEntries } from "../../lib/variables/variableScopes"
import { messageOf } from "../../lib/response/responseError"
import { useAppStore } from "../../store/appStore"
import { isImeEvent } from "../../lib/shell/imeEvent"

export function ProcessEnvEditor({ processEnv }) {
  const dotEnv = useAppStore((s) => s.dotEnv)
  const known = useAppStore((s) => s.processEnv)
  const hasFolder = useAppStore((s) => s.workspaceStatus.path !== "")
  const isRestricted = useAppStore((s) => s.isRestricted)
  const [text, setText] = useState(known.names.join(", "))
  const [failure, setFailure] = useState("")
  const [query, setQuery] = useState("")
  const rows = useMemo(() => dotEnvEntries(known.values), [known.values])
  const missing = known.names.filter((name) => !Object.hasOwn(known.values, name) && !Object.hasOwn(dotEnv, name))

  if (!processEnv) return <p className="p-4 text-xs text-muted-foreground">{TEXT.processEnvWeb}</p>
  if (!hasFolder) return <p className="p-4 text-xs text-muted-foreground">{TEXT.processEnvNoFolder}</p>
  if (isRestricted) return <p className="p-4 text-xs text-muted-foreground">{TEXT.processEnvUntrusted}</p>

  const save = async () => {
    try {
      await processEnv.allow(text.split(","))
      setFailure("")
    } catch (error) {
      setFailure(`${TEXT.processEnvFailed}: ${messageOf(error)}`)
    }
  }

  return (
    <>
      <div className="flex flex-col gap-2 border-b border-border px-4 py-3">
        <p className="text-xs text-muted-foreground">{TEXT.processEnvNote}</p>
        <Input
          value={text}
          onChange={(event) => setText(event.target.value)}
          onBlur={save}
          onKeyDown={(event) => event.key === "Enter" && !isImeEvent(event) && save()}
          aria-label={TEXT.processEnvNames}
          placeholder={TEXT.processEnvPlaceholder}
          controlSize="md"
          className="font-mono"
        />
        {failure && <p role="alert" className="text-xs text-destructive">{failure}</p>}
        {missing.length > 0 && <p className="text-xs text-muted-foreground">{TEXT.processEnvMissing(missing)}</p>}
      </div>
      {rows.length > 0 && (
        <>
          <SearchField value={query} onChange={setQuery} placeholder={TEXT.search} />
          <EnvironmentTable rows={rows} query={query} features={READ_ONLY_FEATURES} />
        </>
      )}
    </>
  )
}
