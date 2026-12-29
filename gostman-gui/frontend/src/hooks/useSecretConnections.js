import { useEffect, useState } from "react"
import { useAppStore } from "../store/appStore"

const NOTHING = { connections: [], kinds: [], failure: "", isLoaded: false }

export function useSecretConnections(secrets) {
  const [state, setState] = useState(NOTHING)

  useEffect(() => {
    if (!secrets) return undefined
    let isCurrent = true
    const reload = async () => {
      try {
        const [kinds, connections] = await Promise.all([secrets.kinds(), secrets.connections()])
        if (isCurrent) setState({ kinds, connections, failure: "", isLoaded: true })
      } catch (error) {
        if (isCurrent) setState((current) => ({ ...current, failure: error.message, isLoaded: true }))
      }
    }
    reload()
    const unsubscribe = secrets.subscribe(reload)
    return () => {
      isCurrent = false
      unsubscribe()
    }
  }, [secrets])

  return state
}

export function useSharedSecretConnections(secrets) {
  const { connections, failure, isLoaded } = useSecretConnections(secrets)
  const setSecretConnections = useAppStore((state) => state.setSecretConnections)

  useEffect(() => {
    setSecretConnections(isLoaded && !failure ? connections : null)
  }, [connections, failure, isLoaded, setSecretConnections])
}
