import { buildReportPage, reportOf } from './runReport'
import { junitOf } from './runReportJunit'
import { JSON_TYPE } from '../request/bodyMime'

export const REPORT_FORMATS = {
  html: { file: 'gostman-report.html', type: 'text/html', build: buildReportPage },
  junit: { file: 'gostman-report.xml', type: 'application/xml', build: (...args) => junitOf(reportOf(...args)) },
  json: { file: 'gostman-report.json', type: JSON_TYPE, build: (...args) => JSON.stringify(reportOf(...args), null, 2) },
}

export const REPORT_FORMAT_IDS = Object.keys(REPORT_FORMATS)
