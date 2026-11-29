import { useState } from "react"
import { ArrowRight } from "lucide-react"
import { Dialog, DialogBody, DialogHeader } from "../ui/dialog"
import { toolWindow } from "../../lib/shell/dialogWindows"
import { SegmentedControl } from "../ui/segmented"
import { CodeDiff } from "../request/CodeDiff"
import { COMPARE_PARTS, describeResponse } from "../../lib/response/responseHistory"
import { RESPONSE_TEXT } from "../../lib/response/responseText"

const COMPARE_WINDOW = toolWindow("response-compare", "wide")

const TEXT = RESPONSE_TEXT.history

const partOptions = () => Object.entries(COMPARE_PARTS).map(([value, part]) => ({ value, label: part.label }))

const FIRST_PART = Object.keys(COMPARE_PARTS)[0]

export function ResponseCompareDialog({ earlier, latest, onClose }) {
  const [partName, setPartName] = useState(FIRST_PART)
  const part = COMPARE_PARTS[partName]

  return (
    <Dialog label={TEXT.compareTitle} size="lg" floating={COMPARE_WINDOW} onClose={onClose}>
      <DialogHeader onClose={onClose}>
        <SegmentedControl label={TEXT.compareParts} options={partOptions()} value={partName} onChange={setPartName} />
        <span className="flex min-w-0 flex-1 items-center gap-2 truncate font-mono text-xs text-muted-foreground">
          {describeResponse(earlier)}
          <ArrowRight aria-label={TEXT.comparedWith} className="h-3.5 w-3.5 shrink-0 rtl:-scale-x-100" />
          {describeResponse(latest)}
        </span>
      </DialogHeader>
      <DialogBody className="min-h-0 flex-1 p-0">
        <CodeDiff
          original={part.text(earlier.response)}
          modified={part.text(latest.response)}
          language={part.language(latest.response)}
        />
      </DialogBody>
    </Dialog>
  )
}
