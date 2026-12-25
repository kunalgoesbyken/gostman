import { parse as parseYaml } from "yaml"
import { isPlainObject, lookup } from "../lib/dataUtils"
import { followRef, has, own, parsePointer, resolvePointer, textOf } from "./openapiRefs"
import { schemaSummary, schemaTree } from "./openapiSchema"
import { OPENAPI_3_LIST, hasQueryMethod, isSupportedOpenApi3 } from "./openapiVersions"

export const MAX_SPEC_BYTES = 10 * 1024 * 1024
export const MAX_OPERATIONS = 10000
export const ORIGIN_PLACEHOLDER = "https://example.com"

const MAX_PARAMETERS = 200
const MAX_MEDIA_TYPES = 20
const MAX_RESPONSES = 60
const MAX_WALK_VALUES = 2000000
const MAX_LISTED_ISSUES = 10
const METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"]
const QUERY_METHOD = "query"
const SWAGGER_2 = /^2(\.0)?$/
const SERVER_VARIABLE = /\{([^{}]*)\}/g
const MEDIA_TYPE = /^[\w!#$&^.+*-]+\/[\w!#$&^.+*-]+$/
const JSON_MEDIA_TYPE = /(^|[/+])json($|[;+])/i
const FORM_MEDIA_TYPE = "application/x-www-form-urlencoded"
const MULTIPART_MEDIA_TYPE = "multipart/form-data"
const FORM_MEDIA_TYPES = [FORM_MEDIA_TYPE, MULTIPART_MEDIA_TYPE]
const DEFAULT_CONSUMES = "application/json"
const SWAGGER_SCHEMES = ["http", "https", "ws", "wss"]
const NAME_MAPS = new Set(["properties", "patternProperties", "schemas", "responses", "parameters", "requestBodies", "headers", "content", "definitions", "$defs", "securitySchemes", "links", "callbacks", "paths", "pathItems", "dependentSchemas"])
const DATA_KEYS = new Set(["example", "examples", "default", "enum", "const", "value"])

export const specTooLarge = "This spec is over the 10 MB limit for this tool."

export const hasHtmlStart = (text) => text.trimStart().startsWith("<")

const utf8Length = (text) => new TextEncoder().encode(text).length

const firstLine = (error) => {
  if (error instanceof RangeError) return "The document is nested too deeply to read."
  return String(error?.message ?? error).split("\n")[0]
}

function readDocument(text) {
  if (!text.trimStart().startsWith("{")) return parseYaml(text)
  try {
    return JSON.parse(text)
  } catch (jsonError) {
    try {
      return parseYaml(text)
    } catch {
      throw jsonError
    }
  }
}

export function parseSpec(text) {
  if (typeof text !== "string" || text.trim() === "") return { empty: true }
  if (text.length > MAX_SPEC_BYTES || utf8Length(text) > MAX_SPEC_BYTES) return { error: specTooLarge }
  if (hasHtmlStart(text)) return { error: "This looks like a web page, not a spec. Use the address of the raw YAML or JSON file." }
  let doc
  try {
    doc = readDocument(text)
  } catch (error) {
    return { error: firstLine(error) }
  }
  if (!isPlainObject(doc)) return { error: "A spec is an object with an openapi or swagger field. This document is not one." }
  return { doc }
}

const issue = (level, message) => ({ level, message })

function detectKind(doc) {
  const openapi = own(doc, "openapi")
  const swagger = own(doc, "swagger")
  if (openapi !== undefined && openapi !== null) {
    const version = textOf(openapi)
    const issues = isSupportedOpenApi3(version) ? [] : [issue("warning", `OpenAPI version "${version}" is not one this viewer lists (OpenAPI ${OPENAPI_3_LIST}, and Swagger 2.0). It is shown as OpenAPI 3 and may be incomplete.`)]
    return { kind: "openapi3", version, issues }
  }
  if (swagger !== undefined && swagger !== null) {
    const version = textOf(swagger)
    const issues = SWAGGER_2.test(version) ? [] : [issue("warning", `Swagger version "${version}" is not 2.0. It is shown as Swagger 2.0 and may be incomplete.`)]
    return { kind: "swagger2", version, issues }
  }
  return { kind: "openapi3", version: "", issues: [issue("error", "The version field is missing. Add openapi: 3.1.0 (or swagger: \"2.0\") at the top of the spec.")] }
}

function serversOfOpenApi(doc) {
  const servers = own(doc, "servers")
  const listed = Array.isArray(servers) ? servers.filter((server) => typeof own(server, "url") === "string") : []
  return listed.length > 0 ? listed : [{ url: "/" }]
}

function serversOfSwagger(doc) {
  const host = textOf(own(doc, "host"))
  const basePath = textOf(own(doc, "basePath"))
  const declared = own(doc, "schemes")
  const schemes = Array.isArray(declared) ? declared.filter((scheme) => SWAGGER_SCHEMES.includes(scheme)) : []
  if (host === "") return [{ url: basePath || "/" }]
  return (schemes.length > 0 ? schemes : [""]).map((scheme) => ({ url: `${scheme ? `${scheme}:` : ""}//${host}${basePath}` }))
}

export function resolveServerUrl(server, base = "") {
  const variables = own(server, "variables")
  const expanded = String(own(server, "url") ?? "/").replace(SERVER_VARIABLE, (match, name) => {
    const entry = isPlainObject(variables) ? lookup(variables, name) : undefined
    const value = own(entry, "default")
    return typeof value === "string" ? value : match
  })
  try {
    return new URL(expanded, base || ORIGIN_PLACEHOLDER).href
  } catch {
    return ORIGIN_PLACEHOLDER
  }
}

function tagsOf(doc) {
  const tags = own(doc, "tags")
  return (Array.isArray(tags) ? tags : [])
    .filter((tag) => typeof own(tag, "name") === "string" && tag.name !== "")
    .map((tag) => ({ name: tag.name, description: textOf(own(tag, "description")) }))
}

const operationTags = (operation) => {
  const tags = own(operation, "tags")
  return [...new Set(Array.isArray(tags) ? tags.filter((tag) => typeof tag === "string" && tag !== "") : [])]
}

function operationEntry(id, method, path, pathItem, operation) {
  const summary = textOf(own(operation, "summary"))
  const operationId = textOf(own(operation, "operationId"))
  const tags = operationTags(operation)
  const upper = method.toUpperCase()
  return {
    id,
    key: `${upper} ${path}`,
    method: upper,
    path,
    summary,
    operationId,
    tags,
    deprecated: own(operation, "deprecated") === true,
    search: `${upper} ${path} ${summary} ${operationId} ${tags.join(" ")}`.toLowerCase(),
    pathItem,
    operation,
  }
}

function methodsOf(doc) {
  return hasQueryMethod(textOf(own(doc, "openapi"))) ? [...METHODS, QUERY_METHOD] : METHODS
}

function listOperations(doc) {
  const paths = own(doc, "paths")
  const operations = []
  const methods = methodsOf(doc)
  let truncated = false
  for (const [path, raw] of isPlainObject(paths) ? Object.entries(paths) : []) {
    if (!path.startsWith("/")) continue
    const followed = followRef(doc, raw)
    if (followed.status !== "ok" || !isPlainObject(followed.node)) continue
    for (const method of methods) {
      const operation = own(followed.node, method)
      if (!isPlainObject(operation)) continue
      if (operations.length >= MAX_OPERATIONS) {
        truncated = true
        break
      }
      operations.push(operationEntry(operations.length, method, path, followed.node, operation))
    }
    if (truncated) break
  }
  return { operations, truncated }
}

function walkChildren(value) {
  return Array.isArray(value) ? value.map((child) => [undefined, child]) : Object.entries(value)
}

export function findBrokenRefs(doc) {
  const broken = new Set()
  const checked = new Map()
  const seen = new Set()
  const stack = [{ value: doc, inMap: false }]
  let visited = 0
  while (stack.length > 0 && visited < MAX_WALK_VALUES) {
    const { value, inMap } = stack.pop()
    if (seen.has(value)) continue
    seen.add(value)
    visited += 1
    const ref = !inMap && isPlainObject(value) ? own(value, "$ref") : undefined
    if (typeof ref === "string") {
      if (!checked.has(ref)) {
        const tokens = parsePointer(ref)
        checked.set(ref, tokens !== null && !resolvePointer(doc, tokens).found)
      }
      if (checked.get(ref)) broken.add(ref)
    }
    for (const [key, child] of walkChildren(value)) {
      if (child === null || typeof child !== "object") continue
      if (!inMap && key !== undefined && (DATA_KEYS.has(key) || key.startsWith("x-"))) continue
      stack.push({ value: child, inMap: !inMap && isPlainObject(child) && NAME_MAPS.has(key) })
    }
  }
  return { broken: [...broken], complete: stack.length === 0 }
}

function referenceIssues(doc) {
  const { broken, complete } = findBrokenRefs(doc)
  const listed = broken.slice(0, MAX_LISTED_ISSUES).map((ref) => issue("error", `Broken reference: ${ref} points to nothing in this document.`))
  const more = broken.length > MAX_LISTED_ISSUES ? [issue("error", `${broken.length - MAX_LISTED_ISSUES} more broken references.`)] : []
  const stopped = complete ? [] : [issue("warning", "The reference check stopped early because the document is very large.")]
  return [...listed, ...more, ...stopped]
}

function pathIssues(doc, operations) {
  const paths = own(doc, "paths")
  if (isPlainObject(paths) && Object.keys(paths).some((path) => path.startsWith("/"))) return operations.length === 0 ? [issue("warning", "The paths in this spec have no operations.")] : []
  const webhooks = has(doc, "webhooks") ? " This document has webhooks, which this viewer does not list." : ""
  return [issue("error", `No paths found.${webhooks}`)]
}

export function describeSpec(doc, { sourceUrl = "" } = {}) {
  const { kind, version, issues } = detectKind(doc)
  const info = own(doc, "info")
  const { operations, truncated } = listOperations(doc)
  const truncation = truncated ? [issue("warning", `Only the first ${MAX_OPERATIONS} operations are listed.`)] : []
  return {
    doc,
    kind,
    specVersion: version,
    sourceUrl,
    title: textOf(own(info, "title")),
    apiVersion: textOf(own(info, "version")),
    description: textOf(own(info, "description")),
    servers: kind === "swagger2" ? serversOfSwagger(doc) : serversOfOpenApi(doc),
    tags: tagsOf(doc),
    operations,
    issues: [...issues, ...pathIssues(doc, operations), ...truncation, ...referenceIssues(doc)],
  }
}

export function groupOperations(operations, tags) {
  const groups = new Map(tags.map((tag) => [tag.name, { name: tag.name, description: tag.description, operations: [] }]))
  const untagged = []
  for (const operation of operations) {
    if (operation.tags.length === 0) untagged.push(operation)
    for (const name of operation.tags) {
      if (!groups.has(name)) groups.set(name, { name, description: "", operations: [] })
      groups.get(name).operations.push(operation)
    }
  }
  const listed = [...groups.values()].filter((group) => group.operations.length > 0)
  return untagged.length > 0 ? [...listed, { name: "", description: "", operations: untagged }] : listed
}

export function filterOperations(operations, query) {
  const words = String(query).toLowerCase().split(/\s+/).filter(Boolean)
  return words.length === 0 ? operations : operations.filter((operation) => words.every((word) => operation.search.includes(word)))
}

function parameterRow(doc, raw) {
  const followed = followRef(doc, raw)
  if (followed.status !== "ok" || !isPlainObject(followed.node)) return { key: `ref:${followed.ref ?? ""}`, name: followed.name ?? "parameter", location: "", unresolved: followed.ref ?? "", external: followed.status === "external" }
  const node = followed.node
  const location = textOf(own(node, "in"))
  const name = textOf(own(node, "name"))
  const content = own(node, "content")
  const media = isPlainObject(content) ? Object.entries(content)[0] : undefined
  const schema = has(node, "schema") ? node.schema : media ? own(media[1], "schema") : node
  return {
    key: `${location}:${name}`,
    name,
    location,
    required: location === "path" || own(node, "required") === true,
    type: schemaSummary(doc, schema),
    description: textOf(own(node, "description")),
    deprecated: own(node, "deprecated") === true,
    raw: node,
  }
}

function mergedParameters(doc, lists) {
  const merged = new Map()
  for (const list of lists) {
    if (!Array.isArray(list)) continue
    for (const raw of list.slice(0, MAX_PARAMETERS)) {
      const row = parameterRow(doc, raw)
      merged.set(row.key, row)
    }
  }
  return [...merged.values()]
}

function findExample(doc, media, schema) {
  if (has(media, "example")) return { found: true, value: media.example }
  const examples = own(media, "examples")
  const first = isPlainObject(examples) ? Object.values(examples)[0] : undefined
  const example = first === undefined ? undefined : followRef(doc, first)
  if (example && example.status === "ok" && has(example.node, "value")) return { found: true, value: example.node.value }
  const followed = followRef(doc, schema)
  if (followed.status !== "ok") return { found: false }
  if (has(followed.node, "example")) return { found: true, value: followed.node.example }
  const list = own(followed.node, "examples")
  return Array.isArray(list) && list.length > 0 ? { found: true, value: list[0] } : { found: false }
}

function contentEntries(doc, content) {
  return (isPlainObject(content) ? Object.entries(content) : []).slice(0, MAX_MEDIA_TYPES).map(([mediaType, media]) => {
    const schema = own(media, "schema")
    return { mediaType, tree: schema === undefined ? null : schemaTree(doc, schema), example: findExample(doc, media, schema) }
  })
}

function mediaTypesOf(operation, doc, keyword, fallback) {
  for (const holder of [operation, doc]) {
    const list = own(holder, keyword)
    if (Array.isArray(list)) return list.filter((entry) => typeof entry === "string")
  }
  return fallback
}

function schemaEntries(doc, mediaTypes, schema, example) {
  const types = mediaTypes.length > 0 ? mediaTypes : [""]
  return types.slice(0, MAX_MEDIA_TYPES).map((mediaType) => ({ mediaType, tree: schema === undefined ? null : schemaTree(doc, schema), example: schema === undefined ? { found: false } : example(schema) }))
}

function formSchema(rows) {
  const properties = Object.fromEntries(rows.map(({ raw }) => [textOf(own(raw, "name")), raw]))
  const required = rows.filter(({ raw }) => own(raw, "required") === true).map(({ raw }) => textOf(own(raw, "name")))
  return { type: "object", properties, required }
}

function swaggerBody(model, operation, rows) {
  const { doc } = model
  const body = rows.find((row) => row.location === "body")
  const form = rows.filter((row) => row.location === "formData")
  const example = (schema) => findExample(doc, {}, schema)
  if (body) return { required: body.required, description: body.description, content: schemaEntries(doc, mediaTypesOf(operation, doc, "consumes", [DEFAULT_CONSUMES]), own(body.raw, "schema"), example) }
  if (form.length === 0) return null
  const hasFile = form.some(({ raw }) => own(raw, "type") === "file")
  const declared = mediaTypesOf(operation, doc, "consumes", []).filter((mediaType) => FORM_MEDIA_TYPES.includes(mediaType))
  const mediaTypes = declared.length > 0 ? declared : [hasFile ? MULTIPART_MEDIA_TYPE : FORM_MEDIA_TYPE]
  return { required: form.some((row) => row.required), description: "", content: schemaEntries(doc, mediaTypes, formSchema(form), () => ({ found: false })) }
}

function openApiBody(doc, operation) {
  const raw = own(operation, "requestBody")
  if (raw === undefined || raw === null) return null
  const followed = followRef(doc, raw)
  if (followed.status !== "ok" || !isPlainObject(followed.node)) return { unresolved: followed.ref ?? "", content: [] }
  return { required: own(followed.node, "required") === true, description: textOf(own(followed.node, "description")), content: contentEntries(doc, own(followed.node, "content")) }
}

function responseEntry(model, operation, status, raw) {
  const { doc, kind } = model
  const followed = followRef(doc, raw)
  if (followed.status !== "ok" || !isPlainObject(followed.node)) return { status, description: "", unresolved: followed.ref ?? "", content: [] }
  const node = followed.node
  const description = textOf(own(node, "description"))
  if (kind !== "swagger2") return { status, description, content: contentEntries(doc, own(node, "content")) }
  const schema = own(node, "schema")
  return { status, description, content: schema === undefined ? [] : schemaEntries(doc, mediaTypesOf(operation, doc, "produces", []), schema, () => ({ found: false })) }
}

function responseEntries(model, operation) {
  const responses = own(operation, "responses")
  return (isPlainObject(responses) ? Object.entries(responses) : [])
    .filter(([status]) => !status.startsWith("x-"))
    .slice(0, MAX_RESPONSES)
    .map(([status, raw]) => responseEntry(model, operation, status, raw))
}

export function operationDetail(model, op) {
  const { doc, kind } = model
  const rows = mergedParameters(doc, [own(op.pathItem, "parameters"), own(op.operation, "parameters")])
  const swagger = kind === "swagger2"
  return {
    description: textOf(own(op.operation, "description")),
    parameters: swagger ? rows.filter((row) => row.location !== "body" && row.location !== "formData") : rows,
    requestBody: swagger ? swaggerBody(model, op.operation, rows) : openApiBody(doc, op.operation),
    responses: responseEntries(model, op.operation),
  }
}

export function operationServer(model, op) {
  const overrides = model.kind === "swagger2" ? undefined : [own(op.operation, "servers"), own(op.pathItem, "servers")].find(Array.isArray)
  const chosen = overrides === undefined ? model.servers : overrides.filter((server) => typeof own(server, "url") === "string")
  return chosen.length > 0 ? chosen[0] : { url: "/" }
}

const usableMediaType = (mediaType) => MEDIA_TYPE.test(mediaType)

function encodedExample(mediaType, value) {
  if (typeof value === "string") return value
  if (JSON_MEDIA_TYPE.test(mediaType)) {
    try {
      return JSON.stringify(value)
    } catch {
      return undefined
    }
  }
  if (mediaType.startsWith(FORM_MEDIA_TYPE) && isPlainObject(value)) {
    const fields = Object.entries(value).map(([name, field]) => [name, typeof field === "string" ? field : JSON.stringify(field)])
    return new URLSearchParams(fields).toString()
  }
  return undefined
}

function acceptOf(responses) {
  const successful = responses.find((response) => /^2/.test(response.status) && response.content.some((entry) => usableMediaType(entry.mediaType)))
  const withContent = successful ?? responses.find((response) => response.content.some((entry) => usableMediaType(entry.mediaType)))
  return withContent?.content.find((entry) => usableMediaType(entry.mediaType))?.mediaType
}

export function curlRequest(model, op, detail) {
  const server = resolveServerUrl(operationServer(model, op), model.sourceUrl)
  const headers = []
  const accept = acceptOf(detail.responses)
  if (accept) headers.push({ key: "Accept", value: accept })
  const entry = detail.requestBody?.content.find((candidate) => usableMediaType(candidate.mediaType))
  let body = ""
  if (entry) {
    headers.push({ key: "Content-Type", value: entry.mediaType })
    body = entry.example.found ? encodedExample(entry.mediaType, entry.example.value) ?? "" : ""
  }
  return { method: op.method, url: `${server.replace(/\/+$/, "")}${op.path}`, headers, body }
}

export const specFileName = (text, name = "") => (/\.(json|ya?ml)$/i.test(name) ? name : text.trimStart().startsWith("{") ? "openapi.json" : "openapi.yaml")
