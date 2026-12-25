import { AlertTriangle, Download } from 'lucide-react'
import { CopyTextButton } from './CopyTextButton'
import { TextBody } from './TextBody'
import { Button } from '../ui/button'
import { Notice, Toolbar } from '../ui/panel'
import { formatBytes } from '../../lib/byteSize'
import { isBase64 } from '../../lib/response/response'
import { RESPONSE_TEXT } from '../../lib/response/responseText'
import { utf8ByteLength } from '../../lib/byteUnits'

const SENT_TEXT = RESPONSE_TEXT.sent

export function RequestBodyTab({ sent, onSave }) {
  const isBinary = isBase64(sent)
  const summary = [sent.contentType, formatBytes(sent.size)].filter(Boolean).join(' · ')
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Toolbar>
        <span dir="ltr" className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">{summary}</span>
        {!isBinary && <CopyTextButton text={sent.body} />}
        {onSave && (
          <Button variant="outline" size="sm" onClick={onSave}>
            <Download />
            {RESPONSE_TEXT.saveToFile}
          </Button>
        )}
      </Toolbar>
      {sent.truncated && <Notice tone="warning" icon={AlertTriangle}>{SENT_TEXT.truncated({ size: formatBytes(sent.size), shown: formatBytes(utf8ByteLength(sent.body)) })}</Notice>}
      {isBinary
        ? <Notice edge="">{SENT_TEXT.binary}</Notice>
        : <div className="min-h-0 flex-1 overflow-auto"><TextBody text={sent.body} /></div>}
    </div>
  )
}
