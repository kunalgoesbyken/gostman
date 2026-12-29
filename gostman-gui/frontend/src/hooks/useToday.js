import { useSyncExternalStore } from 'react'
import { startOfDay, startOfNextDay } from '../lib/tree/historyFilter'

const startOfToday = () => startOfDay(Date.now())

const untilTomorrow = () => startOfNextDay(startOfToday()) - Date.now()

function subscribeToNewDay(notify) {
  let timer = 0
  const arm = () => {
    timer = setTimeout(() => {
      notify()
      arm()
    }, untilTomorrow())
  }
  arm()
  return () => clearTimeout(timer)
}

export const useToday = () => useSyncExternalStore(subscribeToNewDay, startOfToday)
