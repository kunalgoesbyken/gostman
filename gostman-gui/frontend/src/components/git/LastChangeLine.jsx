import { GIT_TEXT as TEXT } from "../../lib/git/gitText"
import { useLastChange } from "../../lib/git/lastChange"
import { openGit } from "../../lib/git/gitSession"
import { formatDateTime } from "../../lib/i18n/format"
import { relativeAge } from "../../lib/i18n/relativeAge"
import { cn } from "../../lib/utils"

const FULL_DATE = { dateStyle: "medium", timeStyle: "short" }

function describe(change) {
  const when = relativeAge(change.date)
  if (change.uncommitted) return change.found ? TEXT.lastChange.uncommittedAfter({ author: change.author, when }) : TEXT.lastChange.uncommitted
  return change.found ? TEXT.lastChange.changed({ author: change.author, when, subject: change.subject }) : TEXT.lastChange.notCommitted
}

function hint(change) {
  const date = new Date(change.date)
  const when = change.found && !Number.isNaN(date.getTime()) ? ` (${formatDateTime(date, FULL_DATE)}, ${change.short})` : ""
  return `${TEXT.lastChange.openHistory}${when}`
}

export function LastChangeLine({ git, kind, id, className }) {
  const change = useLastChange(git, kind, id)
  if (!change) return null
  const showHistory = () => {
    openGit()
    git.showHistory(change.path)
  }
  return (
    <button
      type="button"
      title={hint(change)}
      onClick={showHistory}
      className={cn("block max-w-full truncate text-start text-2xs text-muted-foreground hover:text-foreground", className)}
    >
      {describe(change)}
    </button>
  )
}
