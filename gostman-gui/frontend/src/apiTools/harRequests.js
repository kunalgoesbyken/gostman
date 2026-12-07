import { generateAllSnippets } from "../lib/codegen/codeGenerator"
import { exportToPostman } from "../lib/data/postmanExport"
import { isRecord, recordsOf } from "./harDocument"
import { requestName, savedRequest } from "./requests"

const IGNORED_HEADERS = new Set(["host", "content-length", "connection", "cookie", "proxy-connection", "keep-alive", "transfer-encoding"])
const ACCEPT_ENCODING = "accept-encoding"
const COOKIE = "cookie"
const MAX_FOLDER_NAME = 80
const DEFAULT_ROOT_NAME = "HAR"
const COMPRESSED_FLAG = "--compressed"

const textOf = (value) => (typeof value === "string" ? value : "")

export function bodyTypeOfMime(mime) {
  const essence = textOf(mime).split(";")[0].trim().toLowerCase()
  if (essence === "application/x-www-form-urlencoded") return "form"
  if (essence === "multipart/form-data") return "multipart"
  if (essence === "application/octet-stream") return "binary"
  if (essence === "application/json" || essence.endsWith("+json")) return "json"
  if (essence === "application/xml" || essence === "text/xml" || essence.endsWith("+xml")) return "xml"
  return "text"
}

function requestHeaders(request, { includeCookies }) {
  return recordsOf(request.headers)
    .map((header) => ({ key: textOf(header.name), value: String(header.value ?? "") }))
    .filter(({ key }) => {
      const name = key.trim().toLowerCase()
      if (name === "" || name.startsWith(":")) return false
      return !IGNORED_HEADERS.has(name) || (includeCookies && name === COOKIE)
    })
}

function formBody(params) {
  const search = new URLSearchParams()
  for (const param of params) search.append(textOf(param.name), String(param.value ?? ""))
  return search.toString()
}

function curlBody(postData) {
  if (!isRecord(postData)) return ""
  const text = textOf(postData.text)
  if (text !== "") return text
  const params = recordsOf(postData.params)
  return bodyTypeOfMime(postData.mimeType) === "form" && params.length > 0 ? formBody(params) : ""
}

export function curlCommand(row, options) {
  const headers = requestHeaders(row.entry.request, options)
  const compressed = headers.some(({ key }) => key.toLowerCase() === ACCEPT_ENCODING)
  const prepared = {
    method: row.method,
    url: row.url,
    headers: headers.filter(({ key }) => key.toLowerCase() !== ACCEPT_ENCODING),
    body: curlBody(row.entry.request.postData),
  }
  const command = generateAllSnippets(prepared).curl
  return compressed ? `${command} \\\n  ${COMPRESSED_FLAG}` : command
}

export const curlScript = (rows, options) => rows.map((row) => curlCommand(row, options)).join("\n\n")

const cookieNote = (request) => {
  const names = recordsOf(request.cookies).map((cookie) => textOf(cookie.name)).filter(Boolean)
  return names.length > 0 ? `Cookies sent in the capture (values not imported): ${names.join(", ")}` : ""
}

function paramRows(params, bodyType) {
  return params
    .map((param) => {
      const key = textOf(param.name)
      const fileName = textOf(param.fileName)
      if (bodyType === "multipart" && fileName !== "") return { key, value: "", enabled: true, type: "file", fileName, contentType: textOf(param.contentType) }
      return { key, value: String(param.value ?? ""), enabled: true, ...(bodyType === "multipart" && { type: "text" }) }
    })
    .filter((row) => row.key.trim() !== "")
}

function appBody(postData) {
  if (!isRecord(postData)) return {}
  const bodyType = bodyTypeOfMime(postData.mimeType)
  const params = paramRows(recordsOf(postData.params), bodyType)
  if (params.length > 0 && (bodyType === "form" || bodyType === "multipart")) return { body: JSON.stringify(params), bodyType }
  const text = textOf(postData.text)
  if (text === "") return {}
  return { body: text, bodyType: bodyType === "multipart" ? "text" : bodyType }
}

function appRequest(row, options, folderId, sortOrder) {
  const { request } = row.entry
  const rows = requestHeaders(request, options).map(({ key, value }) => ({ key, value, enabled: true }))
  return savedRequest({
    method: row.method,
    url: row.url,
    headers: JSON.stringify(rows),
    description: options.includeCookies ? "" : cookieNote(request),
    folderId,
    sortOrder,
    ...appBody(request.postData),
  })
}

const cleanName = (name) => {
  const trimmed = textOf(name).trim().slice(0, MAX_FOLDER_NAME)
  return trimmed === "" ? DEFAULT_ROOT_NAME : trimmed
}

const hostOf = (url) => {
  try {
    return new URL(url).host
  } catch {
    return ""
  }
}

export function hostGroups(rows) {
  const groups = new Map()
  let unreadable = 0
  for (const row of rows) {
    const host = hostOf(row.url)
    if (host === "") {
      unreadable += 1
      continue
    }
    if (!groups.has(host)) groups.set(host, [])
    groups.get(host).push(requestName(row.method, row.url))
  }
  return { groups: [...groups].map(([host, names]) => ({ host, names })), unreadable }
}

export function harCollection(rows, { name, includeCookies = false }) {
  const root = { id: crypto.randomUUID(), name: cleanName(name), isOpen: true, parentId: "", sortOrder: 1 }
  const folders = [root]
  const hostFolders = new Map()
  const requests = []
  let unreadable = 0
  for (const row of rows) {
    const host = hostOf(row.url)
    if (host === "") {
      unreadable += 1
      continue
    }
    if (!hostFolders.has(host)) {
      const folder = { id: crypto.randomUUID(), name: host, isOpen: false, parentId: root.id, sortOrder: hostFolders.size + 1 }
      hostFolders.set(host, { folder, count: 0 })
      folders.push(folder)
    }
    const slot = hostFolders.get(host)
    slot.count += 1
    requests.push(appRequest(row, { includeCookies }, slot.folder.id, slot.count))
  }
  return { requests, folders, hosts: hostFolders.size, unreadable, name: root.name }
}

export function postmanCollection(rows, options) {
  const { requests, folders, name, ...counts } = harCollection(rows, options)
  return { collection: exportToPostman(requests, folders, { defaultName: name }), requests: requests.length, ...counts }
}
