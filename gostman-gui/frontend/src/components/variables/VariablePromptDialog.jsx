import { useState } from "react"
import { Button } from "../ui/button"
import { Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog"
import { Input } from "../ui/input"
import { VariableValueField } from "./VariableValueField"
import { ENVIRONMENT_TEXT as TEXT } from "../../lib/variables/environmentText"
import { useAppStore } from "../../store/appStore"

function PromptField({ name, detail, value, autoFocus, onChange }) {
  const description = detail?.description && <span className="text-2xs">{detail.description}</span>
  if (detail?.type) {
    return (
      <div className="flex flex-col gap-1 text-xs text-muted-foreground">
        <span><bdi dir="ltr">{name}</bdi></span>
        <VariableValueField row={{ key: name, value, type: detail.type, choices: detail.choices }} label={name} onChange={(patch) => onChange(patch.value)} />
        {description}
      </div>
    )
  }
  return (
    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
      <span><bdi dir="ltr">{name}</bdi></span>
      <Input
        autoFocus={autoFocus}
        controlSize="md"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="off"
        spellCheck={false}
        dir="ltr"
        className="font-mono"
      />
      {description}
    </label>
  )
}

function OpenVariablePrompt({ names, defaults, details, isForRun, problemsOf, onAnswer }) {
  const [values, setValues] = useState(defaults)
  const [isTried, setIsTried] = useState(false)
  const problems = problemsOf(values)

  const submit = (event) => {
    event.preventDefault()
    if (problems.length > 0) {
      setIsTried(true)
      return
    }
    onAnswer(values)
  }

  return (
    <Dialog label={TEXT.promptTitle} onClose={() => onAnswer(null)}>
      <DialogHeader>
        <DialogTitle>{TEXT.promptTitle}</DialogTitle>
      </DialogHeader>
      <form onSubmit={submit} className="flex min-h-0 flex-col">
        <DialogBody className="flex flex-col gap-3">
          <p className="text-xs text-muted-foreground">{isForRun ? TEXT.promptRunMessage : TEXT.promptMessage}</p>
          {names.map((name, index) => (
            <PromptField key={name} name={name} detail={details[name]} value={values[name] ?? ""} autoFocus={index === 0} onChange={(value) => setValues({ ...values, [name]: value })} />
          ))}
          {isTried && problems.map(({ key, message }) => <p key={key} role="alert" className="text-2xs text-destructive">{message}</p>)}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onAnswer(null)}>{TEXT.promptCancel}</Button>
          <Button type="submit">{isForRun ? TEXT.promptContinue : TEXT.promptSend}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}

export function VariablePromptDialog() {
  const prompt = useAppStore((s) => s.variablePrompt)
  const answerVariables = useAppStore((s) => s.answerVariables)
  return prompt.isOpen ? <OpenVariablePrompt names={prompt.names} defaults={prompt.defaults} details={prompt.details} isForRun={prompt.isForRun} problemsOf={prompt.problemsOf} onAnswer={answerVariables} /> : null
}
