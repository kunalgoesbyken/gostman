const keyOf = (scope, name) => `${scope}\n${name}`

export function settleExtraction(history, extraction, iteration) {
  const extractedIn = new Map(Object.entries(history))
  for (const [scope, names] of Object.entries(extraction?.written ?? {})) {
    for (const name of names) extractedIn.set(keyOf(scope, name), iteration)
  }
  const cleared = new Map()
  const misses = []
  for (const { name, scope, reason } of extraction?.missed ?? []) {
    const key = keyOf(scope, name)
    const isStale = extractedIn.get(key) < iteration
    if (isStale) {
      extractedIn.delete(key)
      cleared.set(scope, [...(cleared.get(scope) ?? []), name])
    }
    misses.push({ name, reason, isCleared: isStale })
  }
  const clears = Object.fromEntries([...cleared].map(([scope, names]) => [scope, Object.fromEntries(names.map((name) => [name, null]))]))
  return { history: Object.fromEntries(extractedIn), clears, misses }
}
