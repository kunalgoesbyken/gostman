import { Badge } from "../ui/badge"
import { CONDITIONS_TEXT as TEXT } from "../../lib/conditions/conditionsText"
import { isSimulated, simulationFacts, simulationName, simulationTitle } from "../../lib/conditions/simulation"

export function SimulationMarker({ response }) {
  if (!isSimulated(response)) return null
  return (
    <Badge variant="clientError" title={simulationTitle(response.simulated)} className="min-w-0 shrink">
      <span className="truncate">{TEXT.marker(simulationName(response.simulated))}</span>
    </Badge>
  )
}

export function SimulationSummary({ simulated }) {
  if (!simulated?.preset) return null
  return (
    <section className="flex flex-col gap-1 border-b border-border px-3 py-2 text-2xs">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="font-medium text-warning">{TEXT.timeline}</span>
        <span className="text-foreground">{simulationName(simulated)}</span>
        {simulationFacts(simulated).map((fact) => <span key={fact} className="font-mono text-muted-foreground">{fact}</span>)}
      </div>
      <p className="text-muted-foreground">{TEXT.timelineNote}</p>
    </section>
  )
}
