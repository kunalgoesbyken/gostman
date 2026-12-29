import { useCallback, useState } from 'react'
import { useLatest } from './useLatest'

const sameInputs = (first, second) => first.length === second.length && first.every((input, index) => Object.is(input, second[index]))

export function useStateFor(inputs, initial) {
  const [held, setHeld] = useState({ inputs, value: initial })
  const latest = useLatest(inputs)
  const value = sameInputs(held.inputs, inputs) ? held.value : initial

  const set = useCallback((next) => setHeld((current) => {
    const isCurrent = sameInputs(current.inputs, latest.current)
    const base = isCurrent ? current.value : initial
    const resolved = typeof next === 'function' ? next(base) : next
    return isCurrent && Object.is(resolved, base) ? current : { inputs: latest.current, value: resolved }
  }), [initial, latest])

  return [value, set]
}
