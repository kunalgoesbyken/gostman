import { callsOf, timeOf } from '../response/callHistory'
import { PLACEHOLDER_OPEN } from '../variables/placeholders'

export const SESSION_ROWS_SHOWN = 200
export const KEPT_READS = 50
export const CHANGES_SHOWN = 200

const SOURCE_MCP = 'mcp'

export const hasPlaceholder = (address) => address.includes(PLACEHOLDER_OPEN)

const newestFirst = (first, second) => second.time - first.time

const nameOf = (source) => source.name ?? ''

function sessionNamed(sessions, name) {
  if (!sessions.has(name)) sessions.set(name, { name, rows: [], changes: [] })
  return sessions.get(name)
}

export function sessionsOf(history, changes = []) {
  const sessions = new Map()
  for (const entry of history) {
    for (const call of callsOf(entry)) {
      if (call.source?.kind === SOURCE_MCP) sessionNamed(sessions, nameOf(call.source)).rows.push({ entry, call, time: timeOf(call) })
    }
  }
  for (const change of changes) sessionNamed(sessions, change.session).changes.push({ ...change, time: Date.parse(change.at) })
  const listed = [...sessions.values()].map((session) => {
    const rows = session.rows.sort(newestFirst)
    const saved = session.changes.sort(newestFirst)
    return { name: session.name, rows, changes: saved, lastTime: Math.max(rows[0]?.time ?? 0, saved[0]?.time ?? 0) }
  })
  return listed.sort((first, second) => second.lastTime - first.lastTime)
}

export function keptReadsNeeded(sessions, keptUrls) {
  const needed = []
  for (const { rows } of sessions) {
    for (const { entry, call } of rows) {
      if (call.responseId && hasPlaceholder(entry.url) && !keptUrls.has(call.responseId)) needed.push({ id: call.responseId, time: timeOf(call) })
    }
  }
  return needed.sort(newestFirst).slice(0, KEPT_READS).map(({ id }) => id)
}

export function addressesAsked(sessions, keptUrls) {
  const asked = new Set()
  for (const { rows } of sessions) {
    for (const { entry, call } of rows) {
      if (entry.url) asked.add(entry.url)
      const reached = keptUrls.get(call.responseId)
      if (reached) asked.add(reached)
    }
  }
  return [...asked]
}

export const hostOfRow = ({ entry, call }, reached, keptUrls) => reached.get(keptUrls.get(call.responseId)) || reached.get(entry.url) || ''

export function hostsOfSession(session, reached, keptUrls) {
  const counts = new Map()
  let unknown = 0
  for (const row of session.rows) {
    const host = hostOfRow(row, reached, keptUrls)
    if (host) counts.set(host, (counts.get(host) ?? 0) + 1)
    else unknown += 1
  }
  const hosts = [...counts].map(([host, calls]) => ({ host, calls })).sort((first, second) => second.calls - first.calls)
  return { hosts, unknown }
}

export function calledHosts(sessions, reached, keptUrls) {
  const callers = new Map()
  for (const session of sessions) {
    for (const { host } of hostsOfSession(session, reached, keptUrls).hosts) {
      if (!callers.has(host)) callers.set(host, [])
      callers.get(host).push(session.name)
    }
  }
  return callers
}
