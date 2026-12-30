import { useRef } from "react"

export function useFilePicker(onFile, inputProps) {
  const ref = useRef(null)
  const pick = (event) => {
    const [file] = event.target.files
    event.target.value = ""
    if (file) onFile(file)
  }
  return {
    open: () => ref.current.click(),
    input: <input ref={ref} type="file" className="hidden" {...inputProps} onChange={pick} />,
  }
}
