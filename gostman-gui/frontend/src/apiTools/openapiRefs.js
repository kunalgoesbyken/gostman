import { isPlainObject } from "../lib/dataUtils"

const MAX_REF_HOPS = 32
const ARRAY_INDEX = /^(0|[1-9]\d*)$/

export const own = (object, key) => (isPlainObject(object) && Object.hasOwn(object, key) ? object[key] : undefined)

export const has = (object, key) => isPlainObject(object) && Object.hasOwn(object, key)

export const textOf = (value) => (typeof value === "string" ? value : typeof value === "number" ? String(value) : "")

export function parsePointer(ref) {
  if (typeof ref !== "string" || !ref.startsWith("#")) return null
  let fragment
  try {
    fragment = decodeURIComponent(ref.slice(1))
  } catch {
    return null
  }
  if (fragment === "") return []
  if (!fragment.startsWith("/")) return null
  return fragment.slice(1).split("/").map((token) => token.replaceAll("~1", "/").replaceAll("~0", "~"))
}

function step(current, token) {
  if (Array.isArray(current)) return ARRAY_INDEX.test(token) && Number(token) < current.length ? { found: true, value: current[Number(token)] } : { found: false }
  return has(current, token) ? { found: true, value: current[token] } : { found: false }
}

export function resolvePointer(doc, tokens) {
  let current = doc
  for (const token of tokens) {
    const next = step(current, token)
    if (!next.found) return { found: false }
    current = next.value
  }
  return { found: true, value: current }
}

export const refName = (ref) => {
  const tokens = parsePointer(ref)
  if (tokens === null) return String(ref)
  return tokens.length === 0 ? "document" : tokens[tokens.length - 1]
}

const failure = (status, ref) => ({ status, ref, name: refName(ref) })

export function followRef(doc, node, trail = []) {
  let current = node
  let seen = trail
  let ref = ""
  let hops = 0
  while (isPlainObject(current) && typeof own(current, "$ref") === "string") {
    ref = current.$ref
    const tokens = parsePointer(ref)
    if (tokens === null) return failure(ref.startsWith("#") ? "unresolved" : "external", ref)
    const key = JSON.stringify(tokens)
    if (seen.includes(key)) return failure("circular", ref)
    hops += 1
    if (hops > MAX_REF_HOPS) return failure("unresolved", ref)
    const target = resolvePointer(doc, tokens)
    if (!target.found) return failure("unresolved", ref)
    seen = [...seen, key]
    current = target.value
  }
  return { status: "ok", node: current, trail: seen, name: ref === "" ? "" : refName(ref) }
}
