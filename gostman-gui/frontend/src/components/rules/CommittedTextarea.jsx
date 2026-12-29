import { useState } from "react"
import { Textarea } from "../ui/textarea"

export function CommittedTextarea({ value, toText, fromText, onCommit, ...props }) {
  const [text, setText] = useState(toText(value))
  return <Textarea value={text} onChange={(event) => setText(event.target.value)} onBlur={() => onCommit(fromText(text))} {...props} />
}
