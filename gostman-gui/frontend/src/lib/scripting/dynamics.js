import { isGeneratedName } from '../variables/variableNames'
import { placeholderSources } from '../variables/placeholders'

const DRAWS_PER_NAME = 100
const OPEN = '{{'.length
const CLOSE = '}}'.length

const valuesOf = (layers) => (layers ?? []).flatMap(({ values }) => Object.values(values ?? {}))

export function pendingDynamics(script, layers) {
  const texts = [script, ...valuesOf(layers)].filter((text) => typeof text === 'string')
  const names = new Set(texts.flatMap(placeholderSources).filter(isGeneratedName))
  return [...names].flatMap((name) => Array.from({ length: DRAWS_PER_NAME }, () => `{{${name}}}`))
}

export async function drawDynamics(expand, script, layers) {
  if (script.trim() === '') return undefined
  const placeholders = pendingDynamics(script, layers)
  if (placeholders.length === 0) return undefined
  try {
    return { placeholders, values: await expand(placeholders, '{}') }
  } catch {
    return undefined
  }
}

export function createDraw(drawn) {
  const queues = new Map()
  const { placeholders = [], values = [] } = drawn ?? {}
  placeholders.forEach((placeholder, index) => {
    const name = placeholder.slice(OPEN, placeholder.length - CLOSE)
    queues.set(name, [...(queues.get(name) ?? []), values[index]])
  })
  return (name) => queues.get(name)?.shift()
}
