import { useMemo, useState } from "react"
import { Cookie, Pencil, Search, X } from "lucide-react"
import { Button, IconButton } from "../ui/button"
import { Checkbox } from "../ui/checkbox"
import { Input } from "../ui/input"
import { Select } from "../ui/select"
import { toolWindow } from "../../lib/shell/dialogWindows"
import { Dialog } from "../ui/dialog"
import { ToolDialogHeader } from "../tools/ToolDialogHeader"
import { EmptyState } from "../ui/emptyState"
import { SectionLabel } from "../ui/panel"
import { TabCount } from "../ui/tabs"
import { SearchField } from "../sidebar/SearchField"
import { useAppStore } from "../../store/appStore"
import { COOKIES_TEXT as TEXT } from "../../lib/auth/cookiesText"
import { BLANK_DRAFT, SAME_SITE_VALUES, checkDraft, cookieFromDraft, draftOf } from "../../lib/auth/cookieForm"
import { identityOf } from "../../lib/auth/cookies"
import { TREE_TEXT } from "../../lib/tree/treeText"

const TABLE_WIDTH = "min-w-[52rem]"
const COLUMNS = "grid grid-cols-[2.5rem_minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)_3.5rem_minmax(0,1.2fr)_3.5rem_4.5rem_4.5rem_3.75rem] items-center gap-2 px-4"
const CELL = "truncate font-mono text-xs"

const matches = (cookie, needle) => `${cookie.name}\n${cookie.domain}`.toLowerCase().includes(needle)

function CookieEditor({ original, cookies, onSave, onCancel }) {
  const [draft, setDraft] = useState(() => (original ? draftOf(original) : BLANK_DRAFT))
  const [isTried, setIsTried] = useState(false)
  const { problems, warnings } = useMemo(() => checkDraft(draft, original, cookies), [draft, original, cookies])
  const change = (patch) => setDraft((current) => ({ ...current, ...patch }))

  const submit = (event) => {
    event.preventDefault()
    if (problems.length > 0) {
      setIsTried(true)
      return
    }
    onSave(cookieFromDraft(draft, original))
  }

  const text = (key, extra) => (
    <label className="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground">
      <span>{TEXT[key]}</span>
      <Input value={draft[key]} onChange={(event) => change({ [key]: event.target.value })} autoComplete="off" spellCheck={false} dir="ltr" className="font-mono" {...extra} />
    </label>
  )

  return (
    <form aria-label={TEXT.editor} onSubmit={submit} className="flex flex-col gap-3 border-b border-border px-4 py-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {text("name", { autoFocus: true })}
        {text("value")}
        {text("domain")}
        {text("path")}
        <label className="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground">
          <span>{TEXT.expires}</span>
          <Input type="datetime-local" value={draft.expires} onChange={(event) => change({ expires: event.target.value })} title={TEXT.expiresHint} />
        </label>
        <div className="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground">
          <span>{TEXT.sameSite}</span>
          <Select value={draft.sameSite} onChange={(event) => change({ sameSite: event.target.value })} aria-label={TEXT.sameSite}>
            <option value="">{TEXT.sameSiteUnset}</option>
            {SAME_SITE_VALUES.map((value) => <option key={value} value={value}>{value}</option>)}
          </Select>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4">
        <Checkbox checked={draft.hostOnly} title={TEXT.hostOnlyHint} onChange={(event) => change({ hostOnly: event.target.checked })}>{TEXT.hostOnly}</Checkbox>
        <Checkbox checked={draft.secure} onChange={(event) => change({ secure: event.target.checked })}>{TEXT.secure}</Checkbox>
        <Checkbox checked={draft.httpOnly} onChange={(event) => change({ httpOnly: event.target.checked })}>{TEXT.httpOnly}</Checkbox>
      </div>
      {isTried && problems.map((problem) => <p key={problem} role="alert" className="text-2xs text-destructive">{problem}</p>)}
      {warnings.map((warning) => <p key={warning} role="status" className="text-2xs text-warning">{warning}</p>)}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>{TEXT.cancel}</Button>
        <Button type="submit" size="sm">{TEXT.save}</Button>
      </div>
    </form>
  )
}

const flagText = (isOn) => (isOn ? TEXT.yes : "")

function CookieRow({ cookie, onToggle, onEdit, onRemove }) {
  const expiry = cookie.expires || TEXT.session
  return (
    <div className={`${COLUMNS} h-8 border-b border-border ${cookie.disabled ? "opacity-50" : ""}`}>
      <Checkbox label={TEXT.send(cookie.name)} title={TEXT.sendHint} checked={!cookie.disabled} onChange={(event) => onToggle(event.target.checked)} />
      <span title={cookie.name} className={`${CELL} text-foreground`}>{cookie.name}</span>
      <span title={cookie.value} className={`${CELL} text-muted-foreground`}>{cookie.value}</span>
      <span title={cookie.domain} className={`${CELL} text-muted-foreground`}>{cookie.domain}</span>
      <span title={cookie.path} className={`${CELL} text-muted-foreground`}>{cookie.path || "/"}</span>
      <span title={expiry} className={`${CELL} text-muted-foreground`}>{expiry}</span>
      <span className={`${CELL} text-muted-foreground`}>{flagText(cookie.secure)}</span>
      <span className={`${CELL} text-muted-foreground`}>{flagText(cookie.httpOnly)}</span>
      <span className={`${CELL} text-muted-foreground`}>{cookie.sameSite}</span>
      <span className="flex justify-end">
        <IconButton label={TEXT.edit(cookie.name)} icon={Pencil} onClick={onEdit} />
        <IconButton label={TEXT.remove(cookie.name)} icon={X} onClick={onRemove} />
      </span>
    </div>
  )
}

const COOKIES_WINDOW = toolWindow("cookies", "wide")
const ADDING = "adding"

export function CookiesDialog({ onClose }) {
  const cookies = useAppStore((s) => s.cookies)
  const saveCookie = useAppStore((s) => s.saveCookie)
  const setCookieSending = useAppStore((s) => s.setCookieSending)
  const removeCookie = useAppStore((s) => s.removeCookie)
  const clearCookies = useAppStore((s) => s.clearCookies)
  const showConfirm = useAppStore((s) => s.showConfirm)
  const [query, setQuery] = useState("")
  const [editing, setEditing] = useState(null)

  const clearAll = () => showConfirm(
    TEXT.clearAllTitle,
    TEXT.clearAllMessage(cookies.length),
    clearCookies,
    null,
    "destructive",
    TEXT.clearAll
  )

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return needle ? cookies.filter((cookie) => matches(cookie, needle)) : cookies
  }, [cookies, query])

  const finish = (cookie) => {
    saveCookie(cookie, editing === ADDING ? undefined : editing)
    setEditing(null)
  }
  const editor = (original) => <CookieEditor key={original ? identityOf(original) : ADDING} original={original} cookies={cookies} onSave={finish} onCancel={() => setEditing(null)} />

  return (
    <Dialog label={TEXT.title} size="lg" floating={COOKIES_WINDOW} onClose={onClose}>
      <ToolDialogHeader featureId="cookies" onClose={onClose}>
        <TabCount>{cookies.length}</TabCount>
        <Button variant="outline" size="sm" className="ms-auto" disabled={editing === ADDING} onClick={() => setEditing(ADDING)}>
          {TEXT.add}
        </Button>
        <Button variant="outline" size="sm" disabled={cookies.length === 0} onClick={clearAll}>
          {TEXT.clearAll}
        </Button>
      </ToolDialogHeader>
      <SearchField value={query} onChange={setQuery} placeholder={TEXT.filter} />
      {editing === ADDING && editor(undefined)}
      {shown.length === 0 ? (
        <div className="min-h-0 flex-1">
          {cookies.length === 0
            ? editing !== ADDING && <EmptyState icon={Cookie} title={TEXT.emptyTitle} description={TEXT.emptyHint} />
            : <EmptyState icon={Search} title={TREE_TEXT.noResultsTitle} description={TEXT.noMatches} />}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-x-auto">
          <div className={`${COLUMNS} ${TABLE_WIDTH} h-8 shrink-0 border-b border-border`}>
            <SectionLabel className="truncate">{TEXT.columns.send}</SectionLabel>
            <SectionLabel className="truncate">{TEXT.columns.name}</SectionLabel>
            <SectionLabel className="truncate">{TEXT.columns.value}</SectionLabel>
            <SectionLabel className="truncate">{TEXT.columns.domain}</SectionLabel>
            <SectionLabel className="truncate">{TEXT.columns.path}</SectionLabel>
            <SectionLabel className="truncate">{TEXT.columns.expires}</SectionLabel>
            <SectionLabel className="truncate">{TEXT.columns.secure}</SectionLabel>
            <SectionLabel className="truncate">{TEXT.columns.httpOnly}</SectionLabel>
            <SectionLabel className="truncate">{TEXT.columns.sameSite}</SectionLabel>
            <span />
          </div>
          <div className={`${TABLE_WIDTH} min-h-0 flex-1 overflow-y-auto`}>
            {shown.map((cookie) => (editing === cookie ? editor(cookie) : (
              <CookieRow
                key={identityOf(cookie)}
                cookie={cookie}
                onToggle={(isSending) => setCookieSending(cookie, isSending)}
                onEdit={() => setEditing(cookie)}
                onRemove={() => removeCookie(cookie)}
              />
            )))}
          </div>
        </div>
      )}
    </Dialog>
  )
}
