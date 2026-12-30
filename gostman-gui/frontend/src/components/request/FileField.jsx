import { useEffect, useState } from "react"
import { Paperclip } from "lucide-react"
import { Button } from "../ui/button"
import { canAttachFromDisk, maxAttachmentBytes, measureAttachment, pickAttachment, readAttachment, shownAttachment } from "../../lib/request/attachments"
import { ATTACHMENT_TEXT } from "../../lib/request/attachmentText"
import { base64ByteLength } from "../../lib/base64"
import { formatBytes } from "../../lib/byteSize"
import { useFilePicker } from "../../hooks/useFilePicker"

const SUMMARY = "min-w-0 flex-1 truncate text-xs"

const sized = (fileName, size) => (size === null ? fileName : `${fileName} (${formatBytes(size)})`)

function useDiskSize(path) {
  const [measured, setMeasured] = useState(null)
  useEffect(() => {
    if (!path || !canAttachFromDisk()) return undefined
    let isCurrent = true
    const keep = (size) => isCurrent && setMeasured({ path, size })
    measureAttachment(path).then(keep, () => keep(null))
    return () => {
      isCurrent = false
    }
  }, [path])
  return measured?.path === path ? measured.size : null
}

function DiskSummary({ fileName, path }) {
  const size = useDiskSize(path)
  return <span title={ATTACHMENT_TEXT.fromDisk(path)} className={`${SUMMARY} font-mono text-foreground`}>{sized(fileName, size)}</span>
}

function FileSummary({ fileName, data, path, hasContent }) {
  if (!fileName) return <span className={`${SUMMARY} text-muted-foreground`}>{ATTACHMENT_TEXT.none}</span>
  if (path) return <DiskSummary fileName={fileName} path={path} />
  if (!hasContent) {
    const missing = ATTACHMENT_TEXT.notChosen(fileName)
    return <span title={missing} className={`${SUMMARY} font-mono text-muted-foreground`}>{missing}</span>
  }
  const summary = sized(fileName, base64ByteLength(data))
  return <span title={summary} className={`${SUMMARY} font-mono text-foreground`}>{summary}</span>
}

function useAttachmentPicker(onChange) {
  const [error, setError] = useState("")

  const picker = useFilePicker(async (file) => {
    const limit = maxAttachmentBytes()
    if (file.size > limit) {
      setError(ATTACHMENT_TEXT.tooLarge(file.name, formatBytes(file.size), formatBytes(limit)))
      return
    }
    setError("")
    onChange(await readAttachment(file))
  })

  const choose = async () => {
    if (!canAttachFromDisk()) {
      picker.open()
      return
    }
    const attachment = await pickAttachment(ATTACHMENT_TEXT.pickTitle)
    if (!attachment) return
    setError("")
    onChange(attachment)
  }

  return { input: picker.input, error, choose }
}

export function FileField({ onChange, ...stored }) {
  const { input, error, choose } = useAttachmentPicker(onChange)
  const { fileName, data, path, hasContent } = shownAttachment(stored)

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex min-w-0 items-center gap-2">
        {input}
        <Button variant="outline" size="sm" onClick={choose}>
          <Paperclip />
          {fileName && hasContent ? ATTACHMENT_TEXT.replace : ATTACHMENT_TEXT.choose}
        </Button>
        <FileSummary fileName={fileName} data={data} path={path} hasContent={hasContent} />
      </div>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
