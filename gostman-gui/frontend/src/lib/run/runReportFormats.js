import { buildReportPage, reportOf } from './runReport'
import { SECOND_MS } from '../time'
import { JSON_TYPE } from '../request/bodyMime'
import { escapeMarkup } from '../docs/markup'

const seconds = (milliseconds) => (milliseconds / SECOND_MS).toFixed(3)

const failureOf = (result) => {
  const failedTests = result.tests.filter((test) => !test.passed).map((test) => test.name)
  return [result.error, ...failedTests].filter(Boolean).join('; ')
}

function testCase(result) {
  const attributes = `classname="${escapeMarkup(result.folder || 'requests')}" name="${escapeMarkup(result.name)}" time="${seconds(result.durationMs)}"`
  if (result.skipped) return `    <testcase ${attributes}><skipped message="${escapeMarkup(result.skipped)}"/></testcase>`
  if (result.failed && !result.handled) return `    <testcase ${attributes}><failure message="${escapeMarkup(failureOf(result))}"/></testcase>`
  return `    <testcase ${attributes}/>`
}

function junitOf(report) {
  const { summary } = report
  const suite = `<testsuite name="${escapeMarkup(report.collection ?? 'Gostman')}" tests="${report.results.length}" failures="${summary.failed}" skipped="${summary.skipped}" time="${seconds(report.durationMs)}">`
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<testsuites>', `  ${suite}`, ...report.results.map(testCase), '  </testsuite>', '</testsuites>', ''].join('\n')
}

export const REPORT_FORMATS = {
  html: { file: 'gostman-report.html', type: 'text/html', build: buildReportPage },
  junit: { file: 'gostman-report.xml', type: 'application/xml', build: (...args) => junitOf(reportOf(...args)) },
  json: { file: 'gostman-report.json', type: JSON_TYPE, build: (...args) => JSON.stringify(reportOf(...args), null, 2) },
}

export const REPORT_FORMAT_IDS = Object.keys(REPORT_FORMATS)
