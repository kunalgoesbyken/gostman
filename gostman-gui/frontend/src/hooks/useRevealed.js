import { useState } from "react"

export function useRevealed(current) {
  const [revealed, setRevealed] = useState([])
  const shown = revealed.includes(current) ? revealed : [...revealed, current]
  if (shown !== revealed) setRevealed(shown)
  return shown
}
