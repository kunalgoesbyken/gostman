import { useEffect, useState } from "react"
import { focusOrigin, returnFocusTo } from "../lib/shell/panes"
import { isFocusLost } from "../lib/tree/rovingFocus"

export function useFocusReturn() {
  const [origin] = useState(focusOrigin)

  useEffect(() => () => {
    if (isFocusLost()) returnFocusTo(origin)
  }, [origin])
}
