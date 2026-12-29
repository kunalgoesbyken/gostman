import { SECOND_MS } from '../time'
import { escapeMarkup } from '../docs/markup'

const SUITES_NAME = 'Gostman'
const FOLDER_SEPARATOR = '/'
const TIME_DIGITS = 3
const PERCENT_DIGITS = 1
const UNPRINTABLE = /(?![\t\n\r])\p{Cc}/gu
const WHITESPACE_ENTITIES = { '\n': '&#xA;', '\r': '&#xD;', '\t': '&#x9;' }
const WHITESPACE = /[\n\r\t]/g
const FRACTION = /\.\d+Z$/

const seconds = (milliseconds) => (milliseconds / SECOND_MS).toFixed(TIME_DIGITS)

const attributeText = (value) => escapeMarkup(String(value).replace(UNPRINTABLE, '')).replace(WHITESPACE, (character) => WHITESPACE_ENTITIES[character])

const attributes = (pairs) => pairs.map(([name, value]) => ` ${name}="${attributeText(value)}"`).join('')

const element = (name, pairs, children = []) => (
  children.length > 0 ? [`<${name}${attributes(pairs)}>`, ...children.map((line) => `  ${line}`), `</${name}>`] : [`<${name}${attributes(pairs)}/>`]
)

const problem = (kind, message) => ({ kind, message })

const caseOf = (name, suite, time, found) => ({
  pairs: [['name', name], ['classname', suite], ['time', time]],
  problem: found,
})

const reportName = (result) => {
  const name = result.folder ? `${result.folder}${FOLDER_SEPARATOR}${result.name}` : result.name
  const iteration = result.iteration > 0 ? ` [iteration ${result.iteration}]` : ''
  const attempt = result.attempts > 1 ? ` [attempt ${result.attempt} of ${result.attempts}]` : ''
  return `${name}${iteration}${attempt}`
}

function requestProblem(result) {
  if (result.skipped) return problem('skipped', result.skipped)
  if (result.handled) return problem('skipped', result.handled)
  if (result.error) return problem('error', result.error)
  const passed = result.tests.filter((test) => test.passed).length
  return result.failed && passed === result.tests.length ? problem('failure', result.status) : null
}

function checkProblem(test, result) {
  if (test.passed) return null
  return problem(result.handled ? 'skipped' : 'failure', test.message)
}

const casesOf = (result, suite) => [
  caseOf(`${result.method} ${result.url}`.trim(), suite, seconds(result.durationMs), requestProblem(result)),
  ...result.tests.map((test) => caseOf(test.name, suite, seconds(0), checkProblem(test, result))),
]

const countOf = (cases, kind) => cases.filter((entry) => entry.problem?.kind === kind).length

const countPairs = (cases) => [
  ['tests', cases.length],
  ['failures', countOf(cases, 'failure')],
  ['errors', countOf(cases, 'error')],
  ['skipped', countOf(cases, 'skipped')],
]

const caseLines = ({ pairs, problem: found }) => element('testcase', pairs, found ? element(found.kind, [['message', found.message]]) : [])

const outputOf = (result) => [
  ...(result.resolvedUrl ? [`${result.method} ${result.resolvedUrl}`.trim()] : []),
  ...result.logs.map((line) => `${line.level}: ${line.text}`),
].join('\n')

const percentText = (value) => value.toFixed(PERCENT_DIGITS)

const coverageProperties = (coverage) => ['operations', 'responses'].flatMap((kind) => [
  [`openapi.${kind}.total`, coverage[kind].total],
  [`openapi.${kind}.covered`, coverage[kind].covered],
  [`openapi.${kind}.percent`, percentText(coverage[kind].percent)],
])

const propertiesOf = (report) => [
  ...(report.environment ? [['environment', report.environment]] : []),
  ...(report.coverage ? coverageProperties(report.coverage) : []),
]

const propertyLines = (properties) => (
  properties.length > 0 ? element('properties', [], properties.flatMap(([name, value]) => element('property', [['name', name], ['value', value]]))) : []
)

function suiteLines(result, timestamp, properties) {
  const name = reportName(result)
  const cases = casesOf(result, name)
  const output = outputOf(result)
  const pairs = [['name', name], ...countPairs(cases), ['time', seconds(result.durationMs)], ['timestamp', timestamp]]
  const children = [...propertyLines(properties), ...cases.flatMap(caseLines), ...(output ? [`<system-out>${escapeMarkup(output)}</system-out>`] : [])]
  return { cases, lines: element('testsuite', pairs, children) }
}

export function junitOf(report) {
  const timestamp = report.startedAt.replace(FRACTION, 'Z')
  const suites = report.results.map((result, index) => suiteLines(result, timestamp, index === 0 ? propertiesOf(report) : []))
  const pairs = [['name', SUITES_NAME], ...countPairs(suites.flatMap((suite) => suite.cases)), ['time', seconds(report.durationMs)]]
  return ['<?xml version="1.0" encoding="UTF-8"?>', ...element('testsuites', pairs, suites.flatMap((suite) => suite.lines)), ''].join('\n')
}
