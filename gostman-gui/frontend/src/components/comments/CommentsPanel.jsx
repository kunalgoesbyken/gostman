import { useEffect, useMemo, useState } from "react"
import { Check, MessageSquare, RotateCcw, Trash2 } from "lucide-react"
import { Badge } from "../ui/badge"
import { Button, IconButton } from "../ui/button"
import { EmptyState } from "../ui/emptyState"
import { InfoTip } from "../ui/infoTip"
import { Input } from "../ui/input"
import { Notice, Panel } from "../ui/panel"
import { MarkdownField } from "../MarkdownField"
import { MarkdownView } from "../MarkdownView"
import { COMMENTS_TEXT as TEXT } from "../../lib/comments/commentsText"
import { TARGET_FOLDER, useCommentsStore, useThreadsOf } from "../../lib/comments/commentsSession"
import { useGitStore } from "../../lib/git/gitSession"
import { formatDateTime } from "../../lib/i18n/format"
import { relativeAge } from "../../lib/i18n/relativeAge"
import { looksLikeCredential } from "../../lib/secrets/credentialLook"
import { AUTHOR_LIMIT } from "../../lib/request/notes"
import { updatePreferences, usePreferences } from "../../lib/appearance/preferences"
import { cn } from "../../lib/utils"

const COMMENT_DATE = { dateStyle: "medium", timeStyle: "short" }
const COMPOSER_ROWS = 3

const absoluteTime = (iso) => {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? "" : formatDateTime(date, COMMENT_DATE)
}

function useAuthor(comments) {
  const { authorName } = usePreferences()
  const [identity, setIdentity] = useState(null)

  useEffect(() => {
    let isCurrent = true
    comments.identity().then((found) => isCurrent && setIdentity(found))
    return () => {
      isCurrent = false
    }
  }, [comments])

  if (identity === null) return { author: null, isKnown: true }
  if (identity.name) return { author: identity, isKnown: true }
  if (authorName.trim()) return { author: { name: authorName.trim(), email: "" }, isKnown: true }
  return { author: null, isKnown: false }
}

function NameForm() {
  const [name, setName] = useState("")
  const save = (event) => {
    event.preventDefault()
    if (name.trim()) updatePreferences({ authorName: name.trim() })
  }
  return (
    <form onSubmit={save} className="space-y-2 border-b border-border p-3">
      <p className="text-xs text-muted-foreground">{TEXT.nameHint}</p>
      <div className="flex items-center gap-2">
        <Input aria-label={TEXT.nameLabel} placeholder={TEXT.namePlaceholder} maxLength={AUTHOR_LIMIT} value={name} onChange={(event) => setName(event.target.value)} className="w-56" />
        <Button type="submit" size="sm" disabled={!name.trim()}>{TEXT.nameSave}</Button>
      </div>
    </form>
  )
}

function Composer({ label, placeholder, submitLabel, limit, onSubmit, onCancel, cancelLabel }) {
  const [text, setText] = useState("")
  const [isBusy, setIsBusy] = useState(false)
  const excess = limit > 0 ? text.length - limit : 0
  const canSubmit = text.trim() !== "" && excess <= 0 && !isBusy

  const submit = async (event) => {
    event.preventDefault()
    if (!canSubmit) return
    setIsBusy(true)
    const saved = await onSubmit(text)
    setIsBusy(false)
    if (saved) setText("")
  }

  return (
    <form onSubmit={submit} className="space-y-2 p-3">
      <MarkdownField value={text} onChange={setText} label={label} placeholder={placeholder} rows={COMPOSER_ROWS} />
      {looksLikeCredential("", text) && <Notice tone="warning" edge="">{TEXT.looksLikeCredential}</Notice>}
      {excess > 0 && <p className="text-xs text-destructive">{TEXT.tooLong(excess)}</p>}
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <Button type="submit" size="sm" disabled={!canSubmit}>{submitLabel}</Button>
          {onCancel && <Button type="button" size="sm" variant="ghost" onClick={onCancel}>{cancelLabel}</Button>}
        </span>
        <InfoTip text={TEXT.secretHint} />
      </div>
    </form>
  )
}

function Entry({ entry }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2 text-xs">
        <span className="font-medium">{entry.author || TEXT.anonymous}</span>
        <span className="text-muted-foreground" title={absoluteTime(entry.at)}>{relativeAge(entry.at)}</span>
      </div>
      <MarkdownView source={entry.text} />
    </div>
  )
}

function Thread({ thread, author, comments, limit }) {
  const [isReplying, setIsReplying] = useState(false)
  const [first, ...replies] = thread.comments

  return (
    <li data-resolved={thread.resolved} className={cn("border-b border-border text-xs", thread.resolved && "opacity-70")}>
      <div className="space-y-3 px-3 py-2">
        <Entry entry={first} />
        {replies.length > 0 && (
          <ul className="space-y-3 border-s-2 border-border ps-3">
            {replies.map((reply) => <li key={reply.id}><Entry entry={reply} /></li>)}
          </ul>
        )}
        <div className="flex items-center gap-2">
          {thread.resolved && <Badge variant="success">{TEXT.resolvedBy(thread.resolvedBy || TEXT.anonymous)}</Badge>}
          <span className="ms-auto flex items-center gap-1">
            {!isReplying && <Button size="sm" variant="ghost" disabled={!author} onClick={() => setIsReplying(true)}>{TEXT.reply}</Button>}
            <Button size="sm" variant="ghost" disabled={!author} onClick={() => comments.resolve(thread.id, author, !thread.resolved)}>
              {thread.resolved ? <RotateCcw /> : <Check />}
              {thread.resolved ? TEXT.reopen : TEXT.resolve}
            </Button>
            <IconButton label={TEXT.deleteThread} icon={Trash2} size="icon-xs" onClick={() => comments.remove(thread.id)} />
          </span>
        </div>
      </div>
      {isReplying && (
        <div className="border-t border-border">
          <Composer
            label={TEXT.replyLabel}
            placeholder={TEXT.replyPlaceholder}
            submitLabel={TEXT.reply}
            limit={limit}
            cancelLabel={TEXT.cancelReply}
            onCancel={() => setIsReplying(false)}
            onSubmit={async (text) => {
              const saved = await comments.reply(thread.id, author, text)
              if (saved) setIsReplying(false)
              return saved
            }}
          />
        </div>
      )}
    </li>
  )
}

function Notices() {
  const { ignored, truncated, failure, problems } = useCommentsStore()
  const isRepo = useGitStore((state) => state.state.isRepo)
  return (
    <>
      {failure && <Notice tone="warning">{failure}</Notice>}
      {ignored && <Notice tone="warning">{TEXT.ignored}</Notice>}
      {!isRepo && !ignored && <Notice>{TEXT.notRepository}</Notice>}
      {truncated && <Notice tone="warning">{TEXT.truncated}</Notice>}
      {problems.length > 0 && <Notice tone="warning" title={problems.map((problem) => `${problem.path}: ${problem.message}`).join("\n")}>{TEXT.problems(problems.length)}</Notice>}
    </>
  )
}

export function CommentsPanel({ kind, id, comments, isSaved = true }) {
  const threads = useThreadsOf(kind, id)
  const limit = useCommentsStore((state) => state.textLimit)
  const { author, isKnown } = useAuthor(comments)
  const [showsResolved, setShowsResolved] = useState(false)
  const open = useMemo(() => threads.filter((thread) => !thread.resolved), [threads])
  const resolved = useMemo(() => threads.filter((thread) => thread.resolved), [threads])
  const shown = showsResolved ? [...open, ...resolved] : open

  return (
    <Panel>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Notices />
        {!isSaved && <Notice>{TEXT.unsaved}</Notice>}
        {!isSaved ? null : isKnown ? (
          author && (
            <div className="border-b border-border">
              <Composer label={TEXT.composerLabel} placeholder={TEXT.composerPlaceholder} submitLabel={TEXT.add} limit={limit} onSubmit={(text) => comments.add(kind, id, author, text)} />
            </div>
          )
        ) : <NameForm />}
        <ul aria-label={TEXT.listLabel}>
          {threads.length === 0 && <EmptyState icon={MessageSquare} title={kind === TARGET_FOLDER ? TEXT.emptyFolder : TEXT.emptyRequest} />}
          {shown.map((thread) => <Thread key={thread.id} thread={thread} author={author} comments={comments} limit={limit} />)}
        </ul>
        {resolved.length > 0 && (
          <div className="flex justify-center p-2">
            <Button size="sm" variant="ghost" onClick={() => setShowsResolved(!showsResolved)}>
              {showsResolved ? TEXT.hideResolved : TEXT.showResolved(resolved.length)}
            </Button>
          </div>
        )}
      </div>
    </Panel>
  )
}
