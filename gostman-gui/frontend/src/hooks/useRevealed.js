import { useEffect, useState } from "react"

export function useRevealed(current) {
  const [revealed, setRevealed] = useState([])
  const shown = revealed.includes(current) ? revealed : [...revealed, current]
  useEffect(() => {
    setRevealed((list) => (list.includes(current) ? list : [...list, current]))
  }, [current])
  return shown
}
