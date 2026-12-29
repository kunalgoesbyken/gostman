import { useSyncExternalStore } from "react"

const unchanging = () => () => {}

const isHydrated = () => true

const notHydratedYet = () => false

export const useHydrated = () => useSyncExternalStore(unchanging, isHydrated, notHydratedYet)
