import { MEGABYTE } from '../byteUnits'
import { openZip } from './zipReader'

const MAX_PART_BYTES = 64 * MEGABYTE
const WORKBOOK_PARTS = 4
const MAX_WORKBOOK_FILES = 1000
const MAIN_NAMESPACE = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const RELATIONSHIP_ATTRIBUTE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

export class WorkbookError extends Error {}

const unreadable = (error) => (error instanceof WorkbookError ? error : new WorkbookError(error.message))

function openWorkbook(buffer) {
  try {
    return openZip(buffer, { files: MAX_WORKBOOK_FILES, bytes: MAX_PART_BYTES * WORKBOOK_PARTS })
  } catch (error) {
    throw unreadable(error)
  }
}

async function readPart(parts, name) {
  try {
    return (await parts.find((part) => part.name === name)?.read())?.text() ?? null
  } catch (error) {
    throw unreadable(error)
  }
}

const parseXml = (text) => new DOMParser().parseFromString(text, 'application/xml')

const children = (parent, name) => [...parent.getElementsByTagNameNS(MAIN_NAMESPACE, name)]

const richText = (element) => children(element, 't').map((node) => node.textContent).join('')

function firstSheetPath(workbook, relationships) {
  const [sheet] = children(workbook, 'sheet')
  if (!sheet) throw new WorkbookError('no sheets')
  const id = sheet.getAttributeNS(RELATIONSHIP_ATTRIBUTE, 'id')
  const match = relationships && [...relationships.getElementsByTagName('Relationship')].find((item) => item.getAttribute('Id') === id)
  const target = match?.getAttribute('Target')
  if (!target) return 'xl/worksheets/sheet1.xml'
  return target.startsWith('/') ? target.slice(1) : `xl/${target}`
}

function columnIndex(reference) {
  const letters = /^[A-Z]+/.exec(reference || '')
  if (!letters) return -1
  return [...letters[0]].reduce((total, letter) => total * 26 + letter.charCodeAt(0) - 64, 0) - 1
}

function cellText(cell, shared) {
  const type = cell.getAttribute('t')
  const value = children(cell, 'v')[0]?.textContent ?? ''
  if (type === 's') return shared[Number(value)] ?? ''
  if (type === 'inlineStr') return richText(cell)
  if (type === 'b') return value.trim() === '1' ? 'true' : 'false'
  return value.trim()
}

function sheetTable(sheet, shared) {
  return children(sheet, 'row').map((row) => {
    const line = []
    for (const cell of children(row, 'c')) {
      const position = columnIndex(cell.getAttribute('r'))
      const column = position < 0 ? line.length : position
      while (line.length <= column) line.push('')
      line[column] = cellText(cell, shared)
    }
    return line
  })
}

export async function readWorkbookRows(buffer) {
  const parts = openWorkbook(buffer)
  const workbookText = await readPart(parts, 'xl/workbook.xml')
  if (!workbookText) throw new WorkbookError('not a workbook')
  const relationshipsText = await readPart(parts, 'xl/_rels/workbook.xml.rels')
  const sheetText = await readPart(
    parts,
    firstSheetPath(parseXml(workbookText), relationshipsText && parseXml(relationshipsText)),
  )
  if (!sheetText) throw new WorkbookError('no sheets')
  const sharedText = await readPart(parts, 'xl/sharedStrings.xml')
  const shared = sharedText ? children(parseXml(sharedText), 'si').map(richText) : []
  const [header = [], ...lines] = sheetTable(parseXml(sheetText), shared)
  const names = header.map((name) => name.trim())
  return lines
    .filter((line) => line.some((value) => value.trim() !== ''))
    .map((line) => Object.fromEntries(names.flatMap((name, index) => (name ? [[name, line[index] ?? '']] : []))))
}
