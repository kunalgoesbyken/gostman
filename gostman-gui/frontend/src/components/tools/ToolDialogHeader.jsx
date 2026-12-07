import { DialogHeader, DialogTitle } from "../ui/dialog"
import { LearnMore } from "../features/LearnMore"
import { featureBlurb, featureById, featureToolLabel, platformLabel } from "../../lib/features/featureIndex"

export function ToolDialogHeader({ featureId, title, onClose, children }) {
  const feature = featureById(featureId)
  const purpose = featureBlurb(feature)
  const platforms = platformLabel(feature)
  return (
    <>
      <DialogHeader divider={false} onClose={onClose}>
        <DialogTitle>{title ?? featureToolLabel(feature)}</DialogTitle>
        {children}
      </DialogHeader>
      <div className="flex shrink-0 items-center gap-2 border-b border-border pb-2 ps-4 pe-2 text-xs text-muted-foreground max-sm:flex-wrap">
        <p className="min-w-0 flex-1 truncate max-sm:basis-full max-sm:whitespace-normal" title={purpose}>{purpose}</p>
        {platforms && <span className="shrink-0">{platforms}</span>}
        <LearnMore feature={feature} />
      </div>
    </>
  )
}
