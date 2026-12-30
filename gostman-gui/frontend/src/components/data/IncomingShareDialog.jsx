import { Dialog, DialogBody, DialogHeader } from "../ui/dialog"
import { ShareOpener } from "./ShareOpener"
import { SHARE_OPEN_TEXT } from "../../lib/data/shareText"

export function IncomingShareDialog({ reference, onImport, onClose }) {
  return (
    <Dialog label={SHARE_OPEN_TEXT.dialogLabel} className="max-w-xl" onClose={onClose}>
      <DialogHeader title={SHARE_OPEN_TEXT.title} onClose={onClose} />
      <DialogBody>
        <p className="pb-3 text-xs text-muted-foreground">
          {SHARE_OPEN_TEXT.intro}
        </p>
        <ShareOpener reference={reference} onImport={onImport} onCancel={onClose} onDone={onClose} />
      </DialogBody>
    </Dialog>
  )
}
