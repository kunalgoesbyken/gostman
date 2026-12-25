import { toOpenCandidate } from "../lib/data/openSource"
import { askEngine } from "./engine"
import { MAX_SPEC_BYTES, specTooLarge } from "./openapiModel"
import { MEGABYTE, utf8ByteLength } from "../lib/byteUnits"
import { WEB_FUNCTION_BODY_BYTES } from "../lib/webLimits"

const READ_ERROR = "That file could not be read as text."

export const convertTooLarge = `This spec is too large to convert here (${WEB_FUNCTION_BODY_BYTES / MEGABYTE} MB is the most the web function takes). Open it in the Gostman desktop app instead.`

export async function readSpecFile(file) {
  if (file.size > MAX_SPEC_BYTES) return { error: specTooLarge }
  try {
    return { text: await file.text() }
  } catch {
    return { error: READ_ERROR }
  }
}

async function readCapped(response) {
  const declared = Number(response.headers.get("content-length"))
  if (declared > MAX_SPEC_BYTES) return { error: specTooLarge }
  if (!response.body) {
    const text = await response.text()
    return text.length > MAX_SPEC_BYTES ? { error: specTooLarge } : { text }
  }
  const reader = response.body.getReader()
  const chunks = []
  let total = 0
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    total += part.value.byteLength
    if (total > MAX_SPEC_BYTES) {
      await reader.cancel()
      return { error: specTooLarge }
    }
    chunks.push(part.value)
  }
  return { text: await new Blob(chunks).text() }
}

async function fetchDirect(url) {
  const response = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer" })
  if (!response.ok) return { error: `That address answered with status ${response.status}.` }
  return readCapped(response)
}

async function fetchThroughEngine(url) {
  const { file } = await askEngine("link=1", { url })
  return file.text.length > MAX_SPEC_BYTES ? { error: specTooLarge } : { text: file.text }
}

export async function loadSpecFromUrl(address) {
  const candidate = toOpenCandidate(address.trim())
  if (candidate.error) return { error: candidate.error }
  try {
    const direct = await fetchDirect(candidate.url)
    return direct.error ? direct : { text: direct.text, url: candidate.url, via: "browser" }
  } catch {
    try {
      const relayed = await fetchThroughEngine(candidate.url)
      return relayed.error ? relayed : { text: relayed.text, url: candidate.url, via: "engine" }
    } catch (failure) {
      return { error: failure.message }
    }
  }
}

export async function convertSpec(text, name) {
  const payload = { action: "import", format: "openapi", files: [{ name, text }], options: { skipStatic: false } }
  if (utf8ByteLength(JSON.stringify(payload)) > WEB_FUNCTION_BODY_BYTES) throw new Error(convertTooLarge)
  const reply = await askEngine("import=1", payload)
  return { requests: reply.requests ?? [], folders: reply.folders ?? [] }
}
