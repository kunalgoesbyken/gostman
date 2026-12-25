import english from '../../../../../locales/en/import.json'
import { messages } from '../i18n/core'
import { formatList } from '../i18n/format'
import { localizedText } from './localized'

const SHOWN_PATHS = 10
const COUNT_SEPARATOR = '; '
const HTML_EXAMPLE = '{{name}}'
const SECRET_EXAMPLE = '{{NAME}}'
const ACTIVE_KINDS = ['scripts', 'oauth', 'commands', 'sockets', 'files', 'awsProfile']
const WEB_LIMIT = '4.5 MB'
const PLACEHOLDERS_CODE = 'importerMessages.exportPlaceholders'

const text = messages('import', english, (t) => {
  const quoted = (names) => names.map((name) => t('importResult.quoted', { name }))
  const forNames = (key) => (names) => t(key, { count: names.length, names: formatList(quoted(names)) })
  const listedKinds = (kinds) => formatList(ACTIVE_KINDS.filter((kind) => kinds.includes(kind)).map((kind) => t(`activeImport.kindLabels.${kind}`)))
  const choice = (oneKey, manyKey) => (kinds) => (kinds.length === 1 ? t(`${oneKey}.${kinds[0]}`) : t(manyKey, { kinds: listedKinds(kinds) }))
  const countedItems = (counts) => [
    t('importCount.request', { count: counts.requests.length }),
    t('importCount.folder', { count: counts.folders.length }),
    ...(counts.environments ? [t('importCount.environment', { count: counts.environments.length })] : []),
    ...(counts.flows?.length > 0 ? [t('importCount.flow', { count: counts.flows.length })] : []),
  ]
  const collectionSummary = (collection) => formatList(countedItems(collection))
  const named = (plan) => plan.name || t('reimport.topLevel')
  const ASKED = 'asked'
  const APPLIED = 'applied'
  const LEFT = 'left'
  const CHANGE_KINDS = ['added', 'replaced', 'heldRequests', 'keptYours', 'conflicts', 'differs', 'notInFile', 'deleted']
  const FIELD_ORDER = ['variables', 'headers', 'auth', 'scripts', 'address', 'description', 'notes', 'assertions']
  const fieldList = (fields) => formatList(FIELD_ORDER.filter((field) => fields.includes(field)).map((field) => t(`reimport.fields.${field}`)))
  const folderLabel = (name, fields) => t('reimport.folderWith', { name, fields: fieldList(fields) })
  const shown = (items) => {
    const hidden = items.length - SHOWN_PATHS
    return formatList([...items.slice(0, SHOWN_PATHS), ...(hidden > 0 ? [t('fileReads.more', { count: hidden })] : [])])
  }
  const folderChanges = (plans, key, fieldsOf) => {
    const labels = plans.flatMap((plan) => plan.changes.filter((change) => fieldsOf(change).length > 0).map((change) => folderLabel(change.name, fieldsOf(change))))
    return labels.length > 0 ? [t(`reimport.changes.${key}`, { count: labels.length, folders: shown(labels) })] : []
  }
  const itemsOf = (plans, mode) => {
    const total = (kind) => plans.reduce((sum, plan) => sum + plan.counts[kind], 0)
    const applied = mode === APPLIED
    const countOf = (kind) => {
      if (kind === 'heldRequests') return applied ? 0 : total(kind)
      return kind === 'replaced' && applied ? total(kind) + total('heldRequests') : total(kind)
    }
    const keyOf = (kind) => (mode === LEFT && kind === 'heldRequests' ? 'heldRequestsLeft' : kind)
    const folders = plans.reduce((sum, plan) => sum + plan.created.length, 0)
    return [
      ...(folders > 0 ? [t('reimport.changes.folders', { count: folders })] : []),
      ...CHANGE_KINDS.filter((kind) => countOf(kind) > 0).map((kind) => t(`reimport.changes.${keyOf(kind)}`, { count: countOf(kind) })),
      ...folderChanges(plans, 'folderEdits', (change) => (applied ? [...change.fields, ...change.heldFields] : change.fields)),
      ...(applied ? [] : folderChanges(plans, mode === LEFT ? 'heldFoldersLeft' : 'heldFolders', (change) => change.heldFields)),
    ]
  }
  const sentence = (plans, mode) => {
    const items = itemsOf(plans, mode)
    return items.length > 0 ? formatList(items) : t('reimport.nothingToChange')
  }
  const block = (plan) => {
    const items = [...itemsOf([plan], ASKED), ...(plan.newHosts.length > 0 ? [t('reimport.newHosts', { count: plan.newHosts.length, hosts: shown(plan.newHosts) })] : [])]
    return items.length > 0 ? items.join('\n') : t('reimport.nothingToChange')
  }
  const hasHeld = (plan) => plan.heldReplacements.length > 0 || plan.changes.some((change) => change.heldFields.length > 0)
  const heldLines = (plans, collection) => [
    ...plans.flatMap((plan) => [
      ...plan.changes.filter((change) => change.heldFields.length > 0).flatMap((change) => [
        t('reimport.heldFolder', { name: change.name, what: fieldList(change.heldFields) }),
        ...(change.shadows.length > 0 ? [t('reimport.heldShadows', { name: change.name, count: change.shadows.length, variables: shown(quoted(change.shadows)) })] : []),
      ]),
      ...plan.heldReplacements.map((held) => t('reimport.heldRequest', { name: quoted([held.name])[0], what: fieldList(held.fields) })),
    ]),
    ...(collection.settings ? [t('reimport.heldFolder', { name: t('reimport.heldCollection'), what: t('reimport.fields.collectionSettings') })] : []),
    ...(collection.shadows.length > 0 ? [t('reimport.heldShadows', { name: t('reimport.heldCollection'), count: collection.shadows.length, variables: shown(quoted(collection.shadows)) })] : []),
    ...(collection.environments.length > 0 ? [t('reimport.heldEnvironments', { name: t('reimport.heldCollection'), count: collection.environments.length, environments: shown(quoted(collection.environments)) })] : []),
  ]

  return {
    import: {
      tooLarge: (name, size, limit) => t('import.tooLarge', { name, size, limit }),
      tooLargeForWeb: (size) => t('import.tooLargeForWeb', { size, limit: WEB_LIMIT }),
      sourceLine: (source, label, counts) => t('import.sourceLine', { source, label, counts }),
    },
    export: {
      get secretsNote() {
        return t('export.secretsNote', { placeholder: SECRET_EXAMPLE })
      },
      summary: (description, collection, name) => t(name ? 'export.summaryNamed' : 'export.summaryAll', { description, name, counts: collectionSummary(collection) }),
      blankedVariables: forNames('export.blankedVariables'),
      uncheckedBodies: forNames('export.uncheckedBodies'),
      placeholderVariables: (names) => localizedText({ code: PLACEHOLDERS_CODE, params: { names: quoted(names), count: names.length } }),
      checkHeading: (count, tool) => t('export.checkHeading', { count, tool }),
      formats: {
        html: {
          get description() {
            return t('export.formats.html.description', { example: HTML_EXAMPLE })
          },
        },
      },
      fileHeading: (name) => `# ${name}`,
    },
    importCount: {
      separator: COUNT_SEPARATOR,
      summary: collectionSummary,
      list: (items) => formatList(items),
      holding: (collections, inside) => t('importCount.holding', { collections, inside }),
    },
    importResult: {
      scopedEnvironments: forNames('importResult.scopedEnvironments'),
      scopedVariables: forNames('importResult.scopedVariables'),
      settingsAttached: forNames('importResult.settingsAttached'),
    },
    fileReads: {
      list: (paths) => {
        const hidden = paths.length - SHOWN_PATHS
        return [...paths.slice(0, SHOWN_PATHS), ...(hidden > 0 ? [t('fileReads.more', { count: hidden })] : [])].join('\n')
      },
    },
    reimport: {
      title: (plans) => t('reimport.title', { count: plans.length, name: named(plans[0]) }),
      summary: (plan) => t('reimport.summary', { name: named(plan), changes: block(plan) }),
      sameName: (plan) => t('reimport.sameName', { count: plan.sameName, name: named(plan) }),
      done: (plans, isApplied) => t('reimport.done', { count: plans.length, name: named(plans[0]), changes: sentence(plans, isApplied ? APPLIED : LEFT) }),
      fromFile: (name) => t('reimport.fromFile', { name }),
      hasHeld,
      heldLines,
    },
    activeImport: {
      kinds: listedKinds,
      title: choice('activeImport.titleOne', 'activeImport.titleMany'),
      withThem: choice('activeImport.withOne', 'activeImport.withMany'),
      withoutThem: choice('activeImport.withoutOne', 'activeImport.withoutMany'),
      leftOut: choice('activeImport.leftOutOne', 'activeImport.leftOut'),
      message: (count, kinds) => t('activeImport.message', { count, kinds: listedKinds(kinds) }),
    },
  }
})

export const IMPORT_COUNT_TEXT = text.importCount
export const IMPORT_TEXT = text.import
export const EXPORT_TEXT = text.export
export const FORMAT_LABELS = text.formatLabels
export const TRANSFER_TEXT = text.transfer
export const IMPORT_RESULT_TEXT = text.importResult
export const REIMPORT_TEXT = text.reimport
export const FILE_READS_TEXT = text.fileReads
export const ACTIVE_IMPORT_TEXT = text.activeImport

export const IMPORT_FORMATS = [
  { value: 'auto', get label() { return text.importFormats.auto } },
  { value: 'postman', label: 'Postman' },
  { value: 'openapi', label: 'OpenAPI' },
  { value: 'insomnia', label: 'Insomnia' },
  { value: 'bruno', label: 'Bruno' },
  { value: 'har', label: 'HAR' },
  { value: 'http', get label() { return text.importFormats.http } },
  { value: 'hoppscotch', label: 'Hoppscotch' },
  { value: 'thunder', label: 'Thunder Client' },
  { value: 'firecamp', label: 'Firecamp' },
  { value: 'httpie', get label() { return text.importFormats.httpie } },
  { value: 'hurl', label: 'Hurl' },
  { value: 'curl', label: 'curl' },
  { value: 'raml', label: 'RAML' },
  { value: 'blueprint', label: 'API Blueprint' },
  { value: 'wsdl', label: 'WSDL' },
  { value: 'gostman', label: 'Gostman' },
]

export const collectionCounts = (collection) => IMPORT_COUNT_TEXT.summary(collection)

export const listedKinds = (kinds) => ACTIVE_IMPORT_TEXT.kinds(kinds)

export const fileReadsParts = (paths) => (paths.length > 0 ? [FILE_READS_TEXT.heading(paths.length), { code: FILE_READS_TEXT.list(paths) }] : [])
