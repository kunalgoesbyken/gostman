import { buildDocs } from "../docs"
import { JSON_TYPE } from "../request/bodyMime"
import { messageOf } from "../response/responseError"
import { exportToGostman, exportToMarkdown, exportToPostman } from "./importExport"
import { EXPORT_TEXT } from "./importText"

const FILE_BASE_NAME = "gostman-export"
export const ZIP_MIME = "application/zip"
export const BACKUP_FORMAT = "gostman"
export const ENVIRONMENT_FORMATS = [BACKUP_FORMAT, "bruno", "http"]
const UNSAFE_NAME_CHARACTERS = new Set(["\\", "/", ":", "*", "?", "\"", "<", ">", "|"])

export const fileStem = (collection) => (
  collection ? Array.from(collection.name, (character) => (UNSAFE_NAME_CHARACTERS.has(character) ? " " : character)).join("").trim() || FILE_BASE_NAME : FILE_BASE_NAME
)

const toJSON = (value) => JSON.stringify(value, null, 2)

const exportFormats = () => [
  {
    value: BACKUP_FORMAT,
    ...EXPORT_TEXT.formats.gostman,
    extension: "json",
    mime: JSON_TYPE,
    build: ({ requests, folders, environments, settings, collectionVariables, sharedOrder, globals, flows }) => toJSON(exportToGostman(requests, folders, environments, settings, collectionVariables, sharedOrder, globals, flows)),
  },
  {
    value: "postman",
    ...EXPORT_TEXT.formats.postman,
    extension: "postman_collection.json",
    mime: JSON_TYPE,
    adapt: "postman",
    build: ({ requests, folders, variables, settings, sharedOrder }) => toJSON(exportToPostman(requests, folders, { variables, settings, sharedOrder })),
  },
  {
    value: "openapi-json",
    ...EXPORT_TEXT.formats.openapiJson,
    extension: "openapi.json",
    mime: JSON_TYPE,
    backend: "openapi",
  },
  {
    value: "openapi-yaml",
    ...EXPORT_TEXT.formats.openapiYaml,
    extension: "openapi.yaml",
    mime: "text/yaml",
    backend: "openapi-yaml",
  },
  {
    value: "markdown",
    ...EXPORT_TEXT.formats.markdown,
    extension: "md",
    mime: "text/markdown",
    build: ({ requests, folders }) => exportToMarkdown(requests, folders),
  },
  {
    value: "html",
    ...EXPORT_TEXT.formats.html,
    fileName: "api-docs.html",
    mime: "text/html",
    hasDocsOptions: true,
    build: ({ requests, folders, settings, docsOptions }) => buildDocs({ requests, folders, settings }, docsOptions),
  },
]

const backendFormats = () => [
  { value: "bruno", ...EXPORT_TEXT.formats.bruno, mime: ZIP_MIME, backend: "bruno" },
  { value: "curl", ...EXPORT_TEXT.formats.curl, fileName: "requests.sh", mime: "text/x-shellscript", backend: "curl" },
  { value: "har", ...EXPORT_TEXT.formats.har, fileName: "requests.har", mime: JSON_TYPE, backend: "har" },
  { value: "http", ...EXPORT_TEXT.formats.http, fileName: "requests.http", mime: "text/plain", backend: "http" },
  { value: "hurl", ...EXPORT_TEXT.formats.hurl, fileName: "requests.hurl", mime: "text/plain", backend: "hurl" },
]

export const previewOf = (files) => (
  files.length === 1 ? files[0].text : files.map((file) => [EXPORT_TEXT.fileHeading(file.name), file.text].join("\n")).join("\n\n")
)

export const toCollection = ({ requests, folders, environments, variables, collectionVariables, settings, sharedOrder }) => (
  { requests, folders, environments, settings, variables: JSON.stringify(variables || {}), variablesMeta: collectionVariables?.meta, sharedOrder }
)

export const adaptedData = (data, { collection, placeholders = [] }) => ({
  ...data,
  requests: collection.requests,
  folders: collection.folders,
  settings: collection.settings,
  variables: { ...JSON.parse(collection.variables || "{}"), ...Object.fromEntries(placeholders.map((name) => [name, ""])) },
})

export const exportFileName = (format, collection) => format.fileName || `${fileStem(collection)}.${format.extension}`

const FORMAT_BRANDS = { postman: "postman", "openapi-json": "openapi", "openapi-yaml": "openapi", bruno: "bruno", curl: "curl" }

export const allFormats = () => [...exportFormats(), ...backendFormats()].map((format) => ({ ...format, brand: FORMAT_BRANDS[format.value] }))

export function buildExport(format, data) {
  try {
    return { content: format.build(data), error: "" }
  } catch (error) {
    return { content: "", error: messageOf(error) }
  }
}
