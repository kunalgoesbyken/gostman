import { useEffect, useMemo, useState } from "react"
import { buildExport, previewOf, toCollection } from "../lib/data/exportFormats"
import { EXPORT_TEXT } from "../lib/data/importText"
import { withoutExportSecrets } from "../lib/secrets/exportRedaction"

const NOT_ADAPTED = { adapted: null, notes: [], warnings: [], isAdapting: false }
const NOT_SETTLED = { ...NOT_ADAPTED, format: null, data: null, importer: null }

function useAdaptedScripts(format, data, importer) {
  const [settled, setSettled] = useState(NOT_SETTLED)
  if (!format.adapt && settled !== NOT_SETTLED) setSettled(NOT_SETTLED)

  useEffect(() => {
    if (!format.adapt) return undefined
    let isCurrent = true
    const settle = (next) => isCurrent && setSettled({ format, data, importer, isAdapting: false, ...next })
    importer.adapt(format.adapt, toCollection(data))
      .then(({ collection, notes, warnings }) => settle({
        adapted: { ...data, requests: collection.requests, folders: collection.folders, settings: collection.settings },
        notes: notes || [],
        warnings: warnings || [],
      }))
      .catch((error) => settle({ adapted: data, notes: [], warnings: [EXPORT_TEXT.adaptFailed(error.message)] }))
    return () => {
      isCurrent = false
    }
  }, [format, data, importer])

  if (!format.adapt) return NOT_ADAPTED
  const isSettled = settled.format === format && settled.data === data && settled.importer === importer
  return isSettled ? settled : { ...settled, isAdapting: true }
}

const NOT_BUILT = { format: null, data: null, importer: null, includeSecrets: null, reply: null, error: "" }

function useBackendExport(format, data, importer, includeSecrets) {
  const [settled, setSettled] = useState(NOT_BUILT)

  useEffect(() => {
    if (!format.backend) return undefined
    let isCurrent = true
    const settle = (next) => isCurrent && setSettled({ format, data, importer, includeSecrets, ...next })
    importer.build(format.backend, toCollection(data), { includeSecrets })
      .then((reply) => settle({ reply, error: "" }))
      .catch((error) => settle({ reply: null, error: error.message }))
    return () => {
      isCurrent = false
    }
  }, [format, data, importer, includeSecrets])

  const isSettled = settled.format === format && settled.data === data && settled.importer === importer && settled.includeSecrets === includeSecrets
  return { reply: settled.reply, error: settled.error, isBuilding: Boolean(format.backend) && !isSettled }
}

const NOT_REDACTED = { collection: null, blanked: [], placeholders: [], unchecked: [] }

const redactionWarnings = ({ blanked, placeholders, unchecked }) => [
  ...(blanked.length > 0 ? [EXPORT_TEXT.blankedVariables(blanked)] : []),
  ...(placeholders.length > 0 ? [EXPORT_TEXT.placeholderVariables(placeholders)] : []),
  ...(unchecked.length > 0 ? [EXPORT_TEXT.uncheckedBodies(unchecked)] : []),
]

function useLocalExport(format, data, importer, includeSecrets, docsOptions) {
  const scripts = useAdaptedScripts(format, data, importer)
  const source = format.adapt ? scripts.adapted : data
  const redaction = useMemo(
    () => (format.redactsSecrets && !includeSecrets && source ? withoutExportSecrets({ ...source, variables: source.variables || {} }) : NOT_REDACTED),
    [format, includeSecrets, source]
  )
  const built = useMemo(
    () => (format.backend || !source ? { content: "", error: "" } : buildExport(format, { ...source, ...redaction.collection, docsOptions, includeSecrets })),
    [format, source, redaction, docsOptions, includeSecrets]
  )
  return { ...built, notes: scripts.notes, warnings: [...scripts.warnings, ...redactionWarnings(redaction)], isPending: scripts.isAdapting }
}

export function useExportContent({ format, data, importer, includeSecrets, docsOptions }) {
  const local = useLocalExport(format, data, importer, includeSecrets, docsOptions)
  const { reply, error, isBuilding } = useBackendExport(format, data, importer, includeSecrets)
  if (!format.backend) return local
  return {
    content: reply ? previewOf(reply.files) : "",
    error,
    notes: reply?.notes || [],
    warnings: reply?.warnings || [],
    isPending: isBuilding,
    reply,
  }
}
