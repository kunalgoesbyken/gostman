import { useId, useState } from "react"
import { X } from "lucide-react"
import { CONTROL_BASE } from "./input"
import { TagBadge } from "../request/TagBadge"
import { normalizeTags, splitTags } from "../../lib/request/tags"
import { LABEL_TEXT } from "../../lib/tree/treeText"
import { cn } from "../../lib/utils"
import { HOVER } from "./interactive"
import { isImeEvent } from "../../lib/shell/imeEvent"

const PICKED_SUGGESTION = "insertReplacementText"
const SEPARATOR = ","

function TagChip({ tag, disabled, onRemove }) {
  return (
    <TagBadge tag={tag} className="gap-0.5 py-0.5 ps-1.5 pe-0.5 text-2xs">
      <button
        type="button"
        disabled={disabled}
        aria-label={LABEL_TEXT.removeTag(tag)}
        onClick={onRemove}
        className={`shrink-0 rounded p-0.5 text-muted-foreground ${HOVER} disabled:pointer-events-none`}
      >
        <X className="h-3 w-3" />
      </button>
    </TagBadge>
  )
}

export function TagsInput({ value, onChange, label, placeholder, suggestions = [], disabled = false, className }) {
  const [draft, setDraft] = useState("")
  const listId = useId()
  const tags = normalizeTags(value)
  const offered = suggestions.filter((tag) => !tags.includes(tag))

  function commit(text) {
    setDraft("")
    const added = splitTags(text)
    if (added.length > 0) onChange(normalizeTags([...tags, ...added]))
  }

  const remove = (tag) => onChange(tags.filter((kept) => kept !== tag))

  function handleChange(event) {
    const text = event.target.value
    if (text.includes(SEPARATOR) || event.nativeEvent.inputType === PICKED_SUGGESTION) commit(text)
    else setDraft(text)
  }

  function handleKeyDown(event) {
    if (isImeEvent(event)) return
    if (event.key === "Enter") {
      event.preventDefault()
      commit(draft)
      return
    }
    if (event.key === "Backspace" && draft === "" && tags.length > 0) remove(tags[tags.length - 1])
  }

  return (
    <div
      className={cn(
        CONTROL_BASE,
        "flex h-auto min-h-7 flex-wrap items-center gap-1 py-0.5 focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-ring focus-within:[outline-style:solid]",
        disabled && "cursor-not-allowed opacity-50",
        className
      )}
    >
      {tags.map((tag) => <TagChip key={tag} tag={tag} disabled={disabled} onRemove={() => remove(tag)} />)}
      <input
        value={draft}
        disabled={disabled}
        aria-label={label}
        list={offered.length > 0 ? listId : undefined}
        placeholder={tags.length === 0 ? placeholder : ""}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onBlur={() => commit(draft)}
        className="h-5 min-w-[6rem] flex-1 bg-transparent [&::-webkit-calendar-picker-indicator]:hidden text-xs text-foreground outline-none placeholder:text-muted-foreground focus-visible:outline-none disabled:cursor-not-allowed"
      />
      {offered.length > 0 && (
        <datalist id={listId}>
          {offered.map((tag) => <option key={tag} value={tag} />)}
        </datalist>
      )}
    </div>
  )
}
