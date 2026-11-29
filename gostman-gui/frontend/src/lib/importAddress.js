import { IMPORT_TEXT } from './importText'

const AUTO_FORMAT = 'auto'
const SPEC_FORMAT = 'openapi'
const SCHEME_SEPARATOR = '://'
const WEB_SCHEMES = ['http:', 'https:']
const LINE_FORMATS = ['http', 'curl']
const HTML_STARTS = ['<!doctype html', '<html']
const MARKUP_START = '<'
const HTML_SNIFF_LENGTH = 2048
const WHITESPACE = /\s/

export const withScheme = (address) => {
  const trimmed = address.trim()
  return trimmed.includes(SCHEME_SEPARATOR) ? trimmed : `https://${trimmed}`
}

export const bareAddress = (text, format) => {
  const trimmed = text.trim()
  if (trimmed === '' || WHITESPACE.test(trimmed) || LINE_FORMATS.includes(format)) return ''
  try {
    return WEB_SCHEMES.includes(new URL(trimmed).protocol) ? trimmed : ''
  } catch {
    return ''
  }
}

const isWebPage = (text) => {
  const trimmed = text.trimStart()
  const head = trimmed.slice(0, HTML_SNIFF_LENGTH).toLowerCase()
  return trimmed.startsWith(MARKUP_START) && HTML_STARTS.some((start) => head.includes(start))
}

const failure = (error, address) => ({ success: false, error, openUrl: address })

export async function readAddress({ openapi, importer }, input, format, options) {
  const address = withScheme(input)
  if (format === AUTO_FORMAT || format === SPEC_FORMAT) {
    const spec = await openapi.read({ url: address })
    if (spec.success) return spec
  }
  const fetched = await importer.fetchFile(address)
  if (fetched.error) return failure(fetched.error, address)
  if (isWebPage(fetched.file.text)) return failure(IMPORT_TEXT.addressWebPage, address)
  const result = await importer.read([fetched.file], format, options)
  return result.success ? result : failure(result.error, address)
}
