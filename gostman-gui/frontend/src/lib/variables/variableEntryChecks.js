import { TYPE_NONE, isMissing, writtenProblem, writtenProblemText } from './requestVariables'
import { asText, checkValues } from './variableScopes'

const rowOf = (entry) => ({
  key: entry.name,
  value: asText(entry.value),
  type: entry.type ?? TYPE_NONE,
  choices: entry.choices,
  required: entry.required === true,
})

export function entryProblem(entry) {
  if (entry.ref) return null
  const row = rowOf(entry)
  const problem = writtenProblem(row)
  return problem === '' ? null : { problem, message: writtenProblemText(row, problem, entry.secret === true) }
}

export const isEmptyRequired = (entry, values) => entry.required === true && isMissing(rowOf(entry), values)

export const answerProblems = (details, answers) => Object.entries(details).flatMap(([name, detail]) => {
  const problem = entryProblem({ name, value: answers[name] ?? '', ...detail })
  return problem ? [{ key: name, ...problem }] : []
})

export const emptySecretNames = (resolved, used) => Array.from(resolved)
  .filter(([name, entry]) => used.has(name) && entry.secret === true && !entry.ref && entry.value === '')
  .map(([name]) => name)

export function emptyRequiredNames(resolved, used) {
  const values = checkValues(resolved)
  return Array.from(resolved)
    .filter(([name, entry]) => used.has(name) && isEmptyRequired({ name, ...entry }, values))
    .map(([name]) => name)
}
