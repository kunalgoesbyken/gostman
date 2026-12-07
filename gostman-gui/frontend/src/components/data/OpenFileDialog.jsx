import { useEffect, useState } from "react"
import { Button } from "../ui/button"
import { Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog"
import { describeCounts } from "../../lib/data/importCounts"
import { FORMAT_LABELS } from "../../lib/data/importText"
import { notesIn, remarksOf, skippedOf, warningsIn } from "../../lib/data/importRemarks"
import { describeShared } from "../../lib/data/shareContent"
import { OPEN_LINK_TEXT } from "../../lib/data/openLinkText"
import { DIALOG_TEXT } from "../../lib/shell/dialogText"
import { OPENED_PATHS_TEXT as TEXT } from "../../lib/storage/workspaceText"

const READING = { status: "reading" }
const READY = "ready"
const FAILED = "failed"

const MUTED = "text-xs text-muted-foreground"

const failure = (error) => ({ status: FAILED, error })

function Summary({ result }) {
  const [source] = result.sources
  const { activeCount } = describeShared(result)
  const remarks = remarksOf(result)
  const lines = [
    TEXT.summary({ format: FORMAT_LABELS[source.format] || source.format, counts: describeCounts(source) }),
    ...(activeCount > 0 ? [OPEN_LINK_TEXT.activeNote(OPEN_LINK_TEXT.items(activeCount))] : []),
    ...notesIn(remarks),
    ...warningsIn(remarks),
    ...skippedOf(result),
  ]
  return (
    <div className="flex flex-col gap-1">
      {lines.map((line) => <p key={line} className={line === lines[0] ? "text-sm text-foreground" : MUTED}>{line}</p>)}
    </div>
  )
}

function Status({ state }) {
  if (state === READING) return <p role="status" className={MUTED}>{TEXT.reading}</p>
  if (state.status === FAILED) return <p role="alert" className="text-sm text-destructive">{state.error}</p>
  return <Summary result={state.result} />
}

export function OpenFileDialog({ file, importer, onImport, onClose }) {
  const [state, setState] = useState(READING)

  useEffect(() => {
    let isCurrent = true
    importer.read([file], "auto", {}).then((result) => {
      if (isCurrent) setState(result.success ? { status: READY, result } : failure(result.error))
    })
    return () => {
      isCurrent = false
    }
  }, [file, importer])

  const confirm = async () => {
    if (await onImport(state.result)) onClose()
  }

  return (
    <Dialog label={TEXT.title} onClose={onClose}>
      <DialogHeader>
        <DialogTitle>{file.name}</DialogTitle>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-3">
        <Status state={state} />
        <p className={MUTED}>{TEXT.trustNote}</p>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" autoFocus onClick={onClose}>{DIALOG_TEXT.cancel}</Button>
        <Button disabled={state.status !== READY} onClick={confirm}>{OPEN_LINK_TEXT.import}</Button>
      </DialogFooter>
    </Dialog>
  )
}
