import { useEffect, useMemo, useState } from "react"
import { adaptedData, buildExport, previewOf, toCollection } from "../lib/data/exportFormats"
import { EXPORT_TEXT } from "../lib/data/importText"
import { localizedText } from "../lib/data/localized"

const NOT_ADAPTED = { adapted: null, notes: [], warnings: [], error: "", isAdapting: false }
const NOT_SETTLED = { ...NOT_ADAPTED, format: null, data: null, importer: null, includeSecrets: null }

function useAdaptedCollection(format, data, importer, includeSecrets) {
  const [settled, setSettled] = useState(NOT_SETTLED)
  if (!format.adapt && settled !== NOT_SETTLED) setSettled(NOT_SETTLED)

  useEffect(() => {
    if (!format.adapt) return undefined
    let isCurrent = true
    const settle = (next) => isCurrent && setSettled({ ...NOT_ADAPTED, format, data, importer, includeSecrets, ...next })
    importer.adapt(format.adapt, toCollection({ ...data, environments: [] }), { includeSecrets })
      .then((reply) => settle({
        adapted: adaptedData(data, reply),
        notes: reply.notes || [],
        warnings: [...(reply.warnings || []), ...(reply.withheld || []).map((message) => localizedText(message, message.code))],
      }))
      .catch((error) => settle(includeSecrets ? { adapted: data, warnings: [EXPORT_TEXT.adaptFailed(error.message)] } : { error: error.message }))
    return () => {
      isCurrent = false
    }
  }, [format, data, importer, includeSecrets])

  if (!format.adapt) return NOT_ADAPTED
  const isSettled = settled.format === format && settled.data === data && settled.importer === importer && settled.includeSecrets === includeSecrets
  return isSettled ? settled : { ...NOT_ADAPTED, isAdapting: true }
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
  return { reply: isSettled ? settled.reply : null, error: isSettled ? settled.error : "", isBuilding: Boolean(format.backend) && !isSettled }
}

function useLocalExport(format, data, importer, includeSecrets, docsOptions) {
  const scripts = useAdaptedCollection(format, data, importer, includeSecrets)
  const source = format.adapt ? scripts.adapted : data
  const built = useMemo(
    () => (format.backend || !source ? { content: "", error: "" } : buildExport(format, { ...source, docsOptions, includeSecrets })),
    [format, source, docsOptions, includeSecrets]
  )
  return { ...built, error: built.error || scripts.error, notes: scripts.notes, warnings: scripts.warnings, isPending: scripts.isAdapting }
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
