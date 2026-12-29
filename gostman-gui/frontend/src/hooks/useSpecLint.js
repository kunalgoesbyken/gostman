import { useEffect, useMemo, useState } from 'react'

const IDLE = { source: null, lint: null, report: null, error: '', text: '' }

export function useSpecLint(source, lint) {
  const [settled, setSettled] = useState(IDLE)

  useEffect(() => {
    let isCurrent = true
    const settle = (next) => isCurrent && setSettled({ source, lint, text: source.text, ...next })
    lint(source).then(
      (report) => settle({ report, error: '' }),
      (error) => settle({ report: null, error: error.message }),
    )
    return () => {
      isCurrent = false
    }
  }, [source, lint])

  const isChecking = settled.source !== source || settled.lint !== lint
  return useMemo(() => ({ report: settled.report, error: settled.error, text: settled.text, isChecking }), [settled, isChecking])
}
