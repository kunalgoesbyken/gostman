import { Info } from 'lucide-react'
import { CopyTextButton } from '../request/CopyTextButton'
import { RequestBodyTab } from '../request/RequestBodyTab'
import { DataTable } from '../ui/dataTable'
import { Notice, SectionLabel } from '../ui/panel'
import { formatBytes } from '../../lib/byteSize'
import { RESPONSE_TEXT } from '../../lib/response/responseText'
import { SENT_BODY, isAuthored } from '../../lib/response/sentView'

const TEXT = RESPONSE_TEXT.request
const COLUMNS = RESPONSE_TEXT.columns

const nameValueColumns = () => [
  { header: COLUMNS.name, key: 'key', width: 'w-1/3', cellClassName: 'text-foreground' },
  { header: COLUMNS.value, key: 'value' },
]

const partColumns = () => [
  { header: COLUMNS.name, key: 'name', width: 'w-1/3', cellClassName: 'text-foreground' },
  { header: COLUMNS.value, text: partValue },
]

function partValue(part) {
  if (part.fileName) return TEXT.fileField({ name: part.fileName, size: formatBytes(part.size) })
  if (part.value === '' && part.size > 0) return TEXT.valueNotKept({ size: formatBytes(part.size) })
  return part.value
}

function Section({ title, count, children }) {
  return (
    <section className="min-w-0 space-y-1">
      <SectionLabel className="block px-3">{count === undefined ? title : `${title} (${count})`}</SectionLabel>
      {children}
    </section>
  )
}

function Facts({ view }) {
  const facts = [
    [TEXT.environment, view.environment],
    [TEXT.auth, view.auth || TEXT.authNone],
  ].filter(([, value]) => value)
  return (
    <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-0.5 px-3 text-2xs">
      {facts.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd dir="auto" className="min-w-0 break-all font-mono text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function BodySection({ view, sent, onSaveSent }) {
  const { body } = view
  if (body.kind === SENT_BODY.PARTS) {
    return <div dir="ltr"><DataTable columns={partColumns()} rows={view.parts} /></div>
  }
  if (body.kind === SENT_BODY.FILE) {
    return <p className="px-3 font-mono text-xs text-foreground">{TEXT.file({ name: body.name, size: formatBytes(body.size) })}</p>
  }
  if (body.kind === SENT_BODY.NONE) return <p className="px-3 text-xs text-muted-foreground">{TEXT.noBody}</p>
  const shown = { body: body.text, bodyEncoding: body.encoding, contentType: body.contentType, size: body.size, truncated: body.truncated }
  const canSave = Boolean(onSaveSent && sent && !sent.truncated)
  return (
    <div className="flex max-h-96 flex-col border-y border-border">
      <RequestBodyTab sent={shown} onSave={canSave ? () => onSaveSent(sent) : undefined} />
    </div>
  )
}

export function SentRequestTab({ view, sent, onSaveSent }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto py-3">
      {isAuthored(view) && <Notice icon={Info} edge="">{TEXT.asWritten}</Notice>}
      <section className="min-w-0 space-y-2">
        <SectionLabel className="block px-3">{TEXT.address}</SectionLabel>
        <div className="flex items-start gap-2 px-3">
          <span className="font-mono text-xs font-medium text-foreground">{view.method}</span>
          <span dir="auto" className="min-w-0 flex-1 break-all font-mono text-xs text-foreground">{view.url}</span>
          <CopyTextButton text={view.url} />
        </div>
        <Facts view={view} />
      </section>
      {view.params.length > 0 && (
        <Section title={TEXT.queryTitle} count={view.params.length}>
          <div dir="ltr"><DataTable columns={nameValueColumns()} rows={view.params} /></div>
        </Section>
      )}
      {view.headers.length > 0 && (
        <Section title={TEXT.headersTitle} count={view.headers.length}>
          <div dir="ltr"><DataTable columns={nameValueColumns()} rows={view.headers} /></div>
        </Section>
      )}
      <Section title={view.body.kind === SENT_BODY.PARTS ? TEXT.partsTitle : TEXT.bodyTitle}>
        <BodySection view={view} sent={sent} onSaveSent={onSaveSent} />
      </Section>
      {view.omitted > 0 && <Notice icon={Info} edge="">{TEXT.omitted(view.omitted)}</Notice>}
    </div>
  )
}
