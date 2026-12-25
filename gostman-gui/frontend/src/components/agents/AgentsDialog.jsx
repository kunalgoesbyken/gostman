import { useMemo, useState } from "react"
import { AlertTriangle, Bot, ChevronDown, ChevronRight, FolderOpen } from "lucide-react"
import { Badge } from "../ui/badge"
import { Button } from "../ui/button"
import { Dialog } from "../ui/dialog"
import { EmptyState } from "../ui/emptyState"
import { Notice, PanelBody, SectionLabel, Toolbar } from "../ui/panel"
import { SegmentedControl } from "../ui/segmented"
import { ToolDialogHeader } from "../tools/ToolDialogHeader"
import { DesktopOnly } from "../DesktopOnly"
import { CallStatus } from "../response/CallStatus"
import { MethodTag } from "../request/MethodTag"
import { CHANGES_SHOWN, SESSION_ROWS_SHOWN, calledHosts, hostsOfSession, sessionsOf } from "../../lib/agents/agentActivity"
import { VIEW_HOSTS, VIEW_SESSIONS, useAgentsStore } from "../../lib/agents/agentsSession"
import { AGENTS_TEXT as TEXT } from "../../lib/agents/agentsText"
import { MODELESS_WINDOWS } from "../../lib/shell/dialogWindows"
import { requestNameOf, shortMomentText, statusText } from "../../lib/response/callDisplay"
import { formatList } from "../../lib/i18n/format"
import { shownUrl } from "../../lib/shownUrl"
import { useAppStore } from "../../store/appStore"
import { HOVER_FILL, LINK_BUTTON, RowButton } from "../ui/interactive"
import { NO_VARIABLES } from "../../lib/variables/placeholders"

const WINDOW = MODELESS_WINDOWS.agents
const NAMES_SHOWN = 5
const REQUESTS_SHOWN = 20

const sessionName = (session) => session.name || TEXT.unnamedSession

function changeText(change) {
  const kind = TEXT.change[`${change.kind}${change.action === "created" ? "Created" : "Updated"}`]
  return kind ? kind({ name: change.name }) : TEXT.change.other({ action: change.action, kind: change.kind, name: change.name })
}

function CallRow({ row, onOpen }) {
  const { entry, call, time } = row
  const address = shownUrl(entry.url, NO_VARIABLES)
  const name = requestNameOf(entry)
  const isNamed = name !== entry.url
  return (
    <li>
      <button type="button" title={TEXT.openCall(isNamed ? name : address)} onClick={() => onOpen(entry, call)} className={`flex w-full min-w-0 flex-col gap-0.5 border-b border-border px-4 py-1.5 text-start text-xs ${HOVER_FILL}`}>
        <span className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 font-mono text-2xs tabular-nums text-muted-foreground">{shortMomentText(time)}</span>
          <MethodTag compact method={entry.method} className="w-10" />
          <span className="min-w-0 flex-1 truncate text-foreground">{isNamed ? name : address}</span>
          <CallStatus call={call} title={statusText(call)} />
        </span>
        {isNamed && <span dir="ltr" className="truncate font-mono text-2xs text-muted-foreground">{address}</span>}
      </button>
    </li>
  )
}

function ChangeRow({ change, request, onOpen }) {
  const line = (
    <>
      <span className="shrink-0 font-mono text-2xs tabular-nums text-muted-foreground">{shortMomentText(change.time)}</span>
      <span className="min-w-0 flex-1 truncate text-foreground">{changeText(change)}</span>
    </>
  )
  return (
    <li className="border-b border-border">
      {request ? (
        <RowButton muted={false} onClick={() => onOpen(request)} className="min-w-0 gap-2 px-4 py-1.5 text-xs">{line}</RowButton>
      ) : (
        <div className="flex min-w-0 items-center gap-2 px-4 py-1.5 text-xs">{line}</div>
      )}
    </li>
  )
}

function SessionDetails({ session, hosts, unknown, requestsById, actions }) {
  const rows = session.rows.slice(0, SESSION_ROWS_SHOWN)
  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-1.5 px-4 pb-2">
        <SectionLabel>{TEXT.hostsCalled}</SectionLabel>
        {hosts.length > 0 ? (
          <ul className="flex flex-wrap gap-1.5">
            {hosts.map(({ host }) => <li key={host}><Badge variant="outline" dir="ltr" className="font-mono">{host}</Badge></li>)}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">{TEXT.noHostsCalled}</p>
        )}
        {unknown > 0 && hosts.length > 0 && <p className="text-2xs text-muted-foreground">{TEXT.hostUnknown(unknown)}</p>}
      </div>
      {session.changes.length > 0 && (
        <>
          <SectionLabel className="px-4 pb-1 pt-2">{TEXT.savedBySession}</SectionLabel>
          <ul className="border-t border-border">
            {session.changes.slice(0, CHANGES_SHOWN).map((change, index) => (
              <ChangeRow key={`${change.at}-${index}`} change={change} request={change.kind === "request" ? requestsById.get(change.id) : undefined} onOpen={actions.openRequest} />
            ))}
          </ul>
        </>
      )}
      {rows.length > 0 ? (
        <ul className="mt-2 border-t border-border">
          {rows.map((row, index) => <CallRow key={`${row.entry.id}-${row.call.at}-${index}`} row={row} onOpen={actions.openHistoryEntry} />)}
        </ul>
      ) : (
        <p className="px-4 py-2 text-xs text-muted-foreground">{TEXT.noCalls}</p>
      )}
      {session.rows.length > rows.length && <p className="px-4 py-2 text-2xs text-muted-foreground">{TEXT.showing({ shown: rows.length, count: session.rows.length })}</p>}
    </div>
  )
}

function SessionCard({ session, isFirst, reached, keptUrls, requestsById, actions }) {
  const [isOpen, setIsOpen] = useState(isFirst)
  const { hosts, unknown } = useMemo(() => hostsOfSession(session, reached, keptUrls), [session, reached, keptUrls])
  const name = sessionName(session)
  const Chevron = isOpen ? ChevronDown : ChevronRight
  return (
    <section aria-label={name} className="border-b border-border">
      <RowButton muted={false} aria-expanded={isOpen} title={isOpen ? TEXT.collapseSession(name) : TEXT.expandSession(name)} onClick={() => setIsOpen(!isOpen)} className="min-h-10 gap-2 px-4 py-1.5">
        <Chevron aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-muted-foreground rtl:-scale-x-100" />
        <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">{name}</span>
        <span className="shrink-0 text-2xs text-muted-foreground">{TEXT.callCount(session.rows.length)}</span>
        <span className="shrink-0 font-mono text-2xs tabular-nums text-muted-foreground max-sm:hidden">{TEXT.lastCall({ time: shortMomentText(session.lastTime) })}</span>
      </RowButton>
      {isOpen && <SessionDetails session={session} hosts={hosts} unknown={unknown} requestsById={requestsById} actions={actions} />}
    </section>
  )
}

function SessionsView({ sessions, reached, keptUrls, requestsById, actions }) {
  if (sessions.length === 0) return <EmptyState icon={Bot} title={TEXT.empty.title} description={TEXT.empty.body} />
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
      {sessions.map((session, index) => (
        <SessionCard key={session.name} session={session} isFirst={index === 0} reached={reached} keptUrls={keptUrls} requestsById={requestsById} actions={actions} />
      ))}
    </div>
  )
}

function RequestLinks({ ids, requestsById, onOpen }) {
  const found = ids.map((id) => requestsById.get(id)).filter(Boolean)
  if (found.length === 0) return null
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
      {found.slice(0, NAMES_SHOWN).map((request) => (
        <button key={request.id} type="button" title={TEXT.hosts.openRequest(request.name)} onClick={() => onOpen(request)} className={LINK_BUTTON}>{requestNameOf(request)}</button>
      ))}
      {found.length > NAMES_SHOWN && <span>{TEXT.hosts.reachedMore({ extra: found.length - NAMES_SHOWN })}</span>}
    </span>
  )
}

function HostRow({ host, callers, requestsById, actions }) {
  const isExplained = host.local || host.approved || host.requests.length > 0
  const onOpen = actions.openRequest
  return (
    <li className="flex flex-col gap-1 border-b border-border px-4 py-2 text-xs">
      <span className="flex items-center gap-2">
        <span dir="ltr" className="min-w-0 flex-1 break-all font-mono text-foreground">{host.host}</span>
        {host.approved && <Button variant="outline" size="sm" title={TEXT.hosts.revokeTitle({ host: host.host })} onClick={() => actions.agents.revokeHost(host.host)}>{TEXT.hosts.revoke}</Button>}
      </span>
      {host.local && <span className="text-muted-foreground">{TEXT.hosts.local}</span>}
      {host.approved && <span className="text-muted-foreground">{TEXT.hosts.approved}</span>}
      {host.requests.length > 0 && (
        <span className="flex flex-col gap-0.5 text-muted-foreground">
          {TEXT.hosts.reachedBy(host.requests.length)}
          <RequestLinks ids={host.requests} requestsById={requestsById} onOpen={onOpen} />
        </span>
      )}
      {!isExplained && <span className="text-warning">{TEXT.hosts.unexplained}</span>}
      {callers && <span className="text-muted-foreground">{TEXT.hosts.calledBy({ names: formatList(callers.map((name) => name || TEXT.unnamedSession), "unit") })}</span>}
    </li>
  )
}

function WrittenValues({ variables }) {
  const labelOf = ({ kind, name }) => {
    if (kind === "environment") return TEXT.hosts.scope.environment({ name })
    if (kind === "folder") return TEXT.hosts.scope.folder({ name })
    return name ? TEXT.hosts.scope.collectionNamed({ name }) : TEXT.hosts.scope.collection
  }
  return (
    <div className="flex flex-col gap-1 px-4 py-2 text-xs">
      <SectionLabel>{TEXT.hosts.agentVariables}</SectionLabel>
      <ul className="flex flex-col gap-0.5">
        {variables.map((written, index) => (
          <li key={index} className="flex flex-wrap gap-x-2 text-muted-foreground">
            <span className="text-foreground">{labelOf(written)}</span>
            <span dir="ltr" className="font-mono">{formatList(written.names, "unit")}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function NotCounted({ activity, requestsById, onOpen }) {
  const authored = activity.authored
  if (authored.length === 0 && activity.variables.length === 0) return null
  return (
    <div className="flex flex-col border-t border-border pt-2">
      <SectionLabel className="px-4 py-1">{TEXT.hosts.notCounted}</SectionLabel>
      <p className="px-4 pb-1 text-xs text-muted-foreground">{TEXT.hosts.notCountedNote}</p>
      {authored.length > 0 && (
        <div className="flex flex-col gap-1 px-4 py-2 text-xs">
          <span className="text-foreground">{TEXT.hosts.agentRequests(authored.length)}</span>
          <RequestLinks ids={authored.slice(0, REQUESTS_SHOWN)} requestsById={requestsById} onOpen={onOpen} />
        </div>
      )}
      {activity.variables.length > 0 && <WrittenValues variables={activity.variables} />}
    </div>
  )
}

function RefusedHosts({ hosts, onAllow }) {
  if (hosts.length === 0) return null
  return (
    <div className="flex flex-col border-b border-border pb-1">
      <SectionLabel className="px-4 pb-1 pt-3">{TEXT.hosts.refused}</SectionLabel>
      <p className="px-4 pb-2 text-xs text-muted-foreground">{TEXT.hosts.refusedNote}</p>
      <ul className="border-t border-border">
        {hosts.map((host) => (
          <li key={host} className="flex items-center gap-2 border-b border-border px-4 py-2 text-xs last:border-b-0">
            <span dir="ltr" className="min-w-0 flex-1 break-all font-mono text-foreground">{host}</span>
            <Button variant="outline" size="sm" title={TEXT.hosts.allowTitle({ host })} onClick={() => onAllow(host)}>{TEXT.hosts.allow}</Button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function HostsView({ activity, sessions, reached, keptUrls, requestsById, hostFailure, actions }) {
  const callers = useMemo(() => calledHosts(sessions, reached, keptUrls), [sessions, reached, keptUrls])
  if (!activity?.folder) return <EmptyState icon={FolderOpen} title={TEXT.unavailable.title} description={TEXT.unavailable.body} />
  const refused = new Set(activity.refused)
  const hosts = activity.hosts.filter((host) => !refused.has(host.host)).sort((first, second) => Number(callers.has(second.host)) - Number(callers.has(first.host)))
  return (
    <PanelBody className="p-0">
      {hostFailure && <Notice tone="destructive" icon={AlertTriangle} role="alert">{TEXT.hosts.changeFailed({ detail: hostFailure })}</Notice>}
      <div className="flex flex-col gap-1.5 px-4 py-3 text-xs text-muted-foreground">
        <p className="text-foreground">{TEXT.hosts.intro}</p>
        <p>{TEXT.hosts.localRule}</p>
        <p>{TEXT.hosts.flagNote}</p>
        <p>{TEXT.hosts.howToRemove}</p>
      </div>
      <RefusedHosts hosts={activity.refused} onAllow={actions.agents.allowHost} />
      {hosts.length === 0 ? (
        <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground">{TEXT.hosts.none}</p>
      ) : (
        <ul className="border-t border-border">
          {hosts.map((host) => <HostRow key={host.host} host={host} callers={callers.get(host.host)} requestsById={requestsById} actions={actions} />)}
        </ul>
      )}
      <NotCounted activity={activity} requestsById={requestsById} onOpen={actions.openRequest} />
    </PanelBody>
  )
}

function AgentsPanel({ requests, actions }) {
  const { view, activity, reached, keptUrls, failure, hostFailure } = useAgentsStore()
  const history = useAppStore((state) => state.requestHistory)
  const sessions = useMemo(() => sessionsOf(history, activity?.changes), [history, activity])
  const requestsById = useMemo(() => new Map(requests.map((request) => [request.id, request])), [requests])
  const views = [
    { value: VIEW_SESSIONS, label: `${TEXT.views.sessions} (${sessions.length})` },
    { value: VIEW_HOSTS, label: `${TEXT.views.hosts} (${activity?.hosts.length ?? 0})` },
  ]
  return (
    <>
      {failure && <Notice tone="destructive" icon={AlertTriangle} role="alert">{TEXT.failed({ detail: failure })}</Notice>}
      <Toolbar>
        <SegmentedControl label={TEXT.viewLabel} options={views} value={view} onChange={actions.agents.setView} />
      </Toolbar>
      {view === VIEW_SESSIONS && <SessionsView sessions={sessions} reached={reached} keptUrls={keptUrls} requestsById={requestsById} actions={actions} />}
      {view === VIEW_HOSTS && <HostsView activity={activity} sessions={sessions} reached={reached} keptUrls={keptUrls} requestsById={requestsById} hostFailure={hostFailure} actions={actions} />}
    </>
  )
}

export function AgentsDialog({ requests, actions }) {
  const { isAvailable, close } = actions.agents
  return (
    <Dialog label={TEXT.title} size={isAvailable ? "lg" : "sm"} className={isAvailable ? "h-[40rem] max-w-4xl" : undefined} floating={isAvailable ? WINDOW : undefined} onClose={close}>
      <ToolDialogHeader featureId="agent-activity" onClose={close} />
      {isAvailable ? <AgentsPanel requests={requests} actions={actions} /> : <DesktopOnly featureId="agent-activity" />}
    </Dialog>
  )
}
