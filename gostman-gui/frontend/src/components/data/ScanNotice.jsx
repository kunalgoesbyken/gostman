import { useState } from "react"
import { TriangleAlert } from "lucide-react"
import { ScanFindings } from "../tools/ScanFindings"
import { Button } from "../ui/button"
import { SCAN_TEXT } from "../../lib/data/scanText"

export function ScanNotice({ state, advice, onGoToRequest, children }) {
  const [isOpen, setIsOpen] = useState(false)
  if (state.error) {
    return <p role="status" className="shrink-0 text-xs text-warning [overflow-wrap:anywhere]">{SCAN_TEXT.failed(state.error)}</p>
  }
  const findings = state.report?.findings ?? []
  if (findings.length === 0) return null

  return (
    <div role="alert" className="flex shrink-0 flex-col gap-2 text-xs">
      <p className="flex items-center gap-1.5 font-medium text-foreground"><TriangleAlert aria-hidden="true" className="size-3.5 shrink-0 text-warning" />{SCAN_TEXT.found(findings.length)}</p>
      <p className="text-muted-foreground">{advice}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
          {isOpen ? SCAN_TEXT.hideFindings : SCAN_TEXT.showFindings}
        </Button>
        {children}
      </div>
      {isOpen && <ScanFindings findings={findings} onGoToRequest={onGoToRequest} className="max-h-48 overflow-y-auto border-y border-border" />}
    </div>
  )
}
