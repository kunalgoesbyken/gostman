import { useEffect, useRef, useState } from 'react'
import { evaluateExtractor, isUsableResponse, readsBodyPath } from '../lib/request/chaining'
import { pathAllowance } from '../lib/scripting/limits'
import { extractInSandbox } from '../lib/scripting/sandbox'
import { useDebouncedValue } from './useDebouncedValue'

const TYPING_PAUSE_MS = 150
const PENDING = { reason: '', value: '' }
const NO_VALUES = new Map()

const pathOf = (extractor) => extractor.expression.trim()

const outcomeOf = (result, index) => (result.error ? { reason: result.error } : result.outcomes[index])

function probesOf(rows) {
  const probes = new Map()
  rows.filter(readsBodyPath).forEach((row) => {
    if (!probes.has(pathOf(row))) probes.set(pathOf(row), row)
  })
  return JSON.stringify([...probes])
}

async function probe(fresh, response) {
  const result = await extractInSandbox(fresh.map(([, row]) => row), response, pathAllowance())
  if (result.error && fresh.length > 1) return (await Promise.all(fresh.map((entry) => probe([entry], response)))).flat()
  return fresh.map(([path], index) => [path, outcomeOf(result, index)])
}

export function useExtractPreview(rows, response) {
  const [found, setFound] = useState({ response: null, values: NO_VALUES })
  const asked = useRef({ response: null, paths: new Set() })
  const probes = useDebouncedValue(probesOf(rows), TYPING_PAUSE_MS)
  const values = found.response === response ? found.values : NO_VALUES

  useEffect(() => {
    if (!isUsableResponse(response)) return
    if (asked.current.response !== response) asked.current = { response, paths: new Set() }
    const current = asked.current
    const fresh = JSON.parse(probes).filter(([path]) => !current.paths.has(path))
    if (fresh.length === 0) return
    fresh.forEach(([path]) => current.paths.add(path))
    probe(fresh, response).then((entries) => setFound((shown) => {
      if (asked.current !== current) return shown
      const base = shown.response === response ? shown.values : NO_VALUES
      return { response, values: new Map([...base, ...entries]) }
    }))
  }, [response, probes])

  return (extractor) => (readsBodyPath(extractor) ? values.get(pathOf(extractor)) ?? PENDING : evaluateExtractor(extractor, response))
}
