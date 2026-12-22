import { createContext, useContext, useMemo } from "react"
import { variableMap } from "../lib/variables/variableScopes"
import { selectResolvedVariables, selectVariableMap, useAppStore } from "../store/appStore"

const ExtraVariables = createContext(null)

export const ExtraVariablesProvider = ExtraVariables.Provider

export function useVariableMap() {
  const shared = useAppStore(selectVariableMap)
  const resolved = useAppStore(selectResolvedVariables)
  const connections = useAppStore((state) => state.secretConnections)
  const extra = useContext(ExtraVariables)
  return useMemo(() => (extra ? variableMap(new Map([...resolved, ...extra]), connections) : shared), [shared, resolved, connections, extra])
}
