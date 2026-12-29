export const OPENAPI_3_SUPPORTED = ["3.0", "3.1", "3.2"]
export const QUERY_METHOD_SINCE = "3.2"

export const OPENAPI_3_LIST = `${OPENAPI_3_SUPPORTED.slice(0, -1).join(", ")} and ${OPENAPI_3_SUPPORTED.at(-1)}`

const majorMinor = (version) => /^(\d+\.\d+)(\.|$)/.exec(version)?.[1]

export const isSupportedOpenApi3 = (version) => OPENAPI_3_SUPPORTED.includes(majorMinor(version))

export const hasQueryMethod = (version) => {
  const index = OPENAPI_3_SUPPORTED.indexOf(majorMinor(version))
  return index >= 0 && index >= OPENAPI_3_SUPPORTED.indexOf(QUERY_METHOD_SINCE)
}
