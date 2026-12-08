import { ShieldAlert } from "lucide-react"
import { ENVIRONMENT_TEXT as TEXT } from "../../lib/variables/environmentText"
import { isProtectedEnvironment } from "../../lib/variables/environmentChain"
import { environmentFor, useAppStore } from "../../store/appStore"

const protectedNameOf = (state) => {
  const environment = environmentFor(state)
  return environment && isProtectedEnvironment(state.environments, environment, state.folders) ? environment.name : ""
}

export function ProtectedStrip() {
  const name = useAppStore(protectedNameOf)
  if (!name) return null
  return (
    <div role="status" className="flex shrink-0 items-center gap-2 bg-warning px-3 py-1 text-xs font-medium text-warning-foreground">
      <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      <span className="min-w-0 flex-1 truncate">{TEXT.protectedBar(name)}</span>
    </div>
  )
}
