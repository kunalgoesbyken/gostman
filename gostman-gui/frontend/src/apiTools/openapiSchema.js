import { isPlainObject } from "../lib/dataUtils"
import { followRef, has, own } from "./openapiRefs"

export const SCHEMA_LIMITS = { depth: 8, nodes: 400 }

const ENUM_PREVIEW = 6
const DESCRIPTION_LENGTH = 240
const COMPOSITIONS = ["oneOf", "anyOf"]

const clip = (text, length) => (text.length > length ? `${text.slice(0, length)}…` : text)

const describedValue = (value) => {
  if (value === null) return "null"
  if (Array.isArray(value)) return "[…]"
  if (typeof value === "object") return "{…}"
  return String(value)
}

function typesOf(schema) {
  const type = own(schema, "type")
  if (Array.isArray(type)) return type.filter((entry) => typeof entry === "string")
  return typeof type === "string" ? [type] : []
}

function inferredType(schema) {
  if (has(schema, "properties") || has(schema, "additionalProperties")) return "object"
  if (has(schema, "items")) return "array"
  return ""
}

function typeLabel(schema) {
  const types = typesOf(schema)
  const base = types.length > 0 ? types.join(" | ") : inferredType(schema)
  const label = base || COMPOSITIONS.find((keyword) => Array.isArray(own(schema, keyword))) || (Array.isArray(own(schema, "allOf")) ? "allOf" : "any")
  const nullable = own(schema, "nullable") === true && !types.includes("null") ? " | null" : ""
  const format = typeof own(schema, "format") === "string" ? ` (${schema.format})` : ""
  return `${label}${format}${nullable}`
}

function enumText(schema) {
  const values = own(schema, "enum")
  if (!Array.isArray(values) || values.length === 0) return ""
  const shown = values.slice(0, ENUM_PREVIEW).map(describedValue).join(" | ")
  return `enum: ${shown}${values.length > ENUM_PREVIEW ? " | …" : ""}`
}

function descriptionOf(schema) {
  const text = own(schema, "description")
  return typeof text === "string" ? clip(text, DESCRIPTION_LENGTH) : ""
}

function requiredNames(schema) {
  const names = own(schema, "required")
  return new Set(Array.isArray(names) ? names.filter((name) => typeof name === "string") : [])
}

const marker = (name, label, extra = {}) => ({ name, label, children: [], ...extra })

function brokenReference(followed, name) {
  if (followed.status === "circular") return marker(name, `circular: ${followed.name}`, { circular: true })
  if (followed.status === "external") return marker(name, "external reference", { external: followed.ref })
  return marker(name, "unresolved reference", { note: followed.ref })
}

function hasNested(schema) {
  return ["properties", "items", "allOf", "oneOf", "anyOf", "additionalProperties"].some((keyword) => has(schema, keyword))
}

function absorb(target, member) {
  const names = new Set(target.map((child) => child.name))
  for (const child of member.children) {
    if (!names.has(child.name)) target.push(child)
  }
}

function propertyChildren(doc, schema, trail, depth, budget) {
  const properties = own(schema, "properties")
  const required = requiredNames(schema)
  const children = []
  for (const [name, value] of isPlainObject(properties) ? Object.entries(properties) : []) {
    const child = build(doc, value, name, trail, depth + 1, budget)
    if (child) children.push({ ...child, required: required.has(name) })
  }
  return children
}

function singleChild(doc, schema, keyword, label, trail, depth, budget) {
  const value = own(schema, keyword)
  if (!isPlainObject(value) && typeof value !== "boolean") return []
  if (keyword === "additionalProperties" && value === true) return []
  const child = build(doc, value, label, trail, depth + 1, budget)
  return child ? [child] : []
}

function compositionChildren(doc, schema, keyword, trail, depth, budget) {
  const members = own(schema, keyword)
  if (!Array.isArray(members)) return []
  const children = []
  members.forEach((member, index) => {
    const child = build(doc, member, `option ${index + 1}`, trail, depth + 1, budget)
    if (child) children.push(child)
  })
  return children
}

function mergedAllOf(doc, schema, trail, depth, budget, children) {
  const members = own(schema, "allOf")
  if (!Array.isArray(members)) return
  members.forEach((member) => {
    const node = build(doc, member, "allOf", trail, depth + 1, budget)
    if (!node) return
    if (node.children.length > 0 && !node.circular) absorb(children, node)
    else if (node.circular || node.external || node.note) children.push(node)
  })
}

function childrenOf(doc, schema, trail, depth, budget) {
  const fields = propertyChildren(doc, schema, trail, depth, budget)
  mergedAllOf(doc, schema, trail, depth, budget, fields)
  const required = requiredNames(schema)
  const children = fields.map((child) => (required.has(child.name) ? { ...child, required: true } : child))
  children.push(...singleChild(doc, schema, "items", "items", trail, depth, budget))
  children.push(...singleChild(doc, schema, "additionalProperties", "additionalProperties", trail, depth, budget))
  for (const keyword of COMPOSITIONS) children.push(...compositionChildren(doc, schema, keyword, trail, depth, budget))
  return children
}

function build(doc, raw, name, trail, depth, budget) {
  if (budget.nodes >= budget.limits.nodes) {
    budget.cut = true
    return null
  }
  budget.nodes += 1
  const followed = followRef(doc, raw, trail)
  if (followed.status !== "ok") return brokenReference(followed, name)
  const schema = followed.node
  const ref = followed.trail.length > trail.length ? followed.name : ""
  if (schema === true || schema === false) return marker(name, schema ? "any" : "never", { ref })
  if (!isPlainObject(schema)) return marker(name, "invalid schema", { ref })
  const node = { name, label: typeLabel(schema), ref, description: descriptionOf(schema), enumText: enumText(schema), deprecated: own(schema, "deprecated") === true, children: [] }
  if (depth >= budget.limits.depth) {
    if (hasNested(schema)) node.note = "depth limit reached"
    return node
  }
  node.children = childrenOf(doc, schema, followed.trail, depth, budget)
  if (node.children.length > 0 && node.label === "allOf") node.label = "object"
  return node
}

export function schemaTree(doc, schema, limits = SCHEMA_LIMITS) {
  const budget = { nodes: 0, cut: false, limits }
  const root = build(doc, schema, null, [], 0, budget)
  return { root, truncated: budget.cut }
}

export function schemaSummary(doc, schema) {
  const followed = followRef(doc, schema)
  if (followed.status !== "ok") return followed.status === "circular" ? `circular: ${followed.name}` : followed.name
  if (!isPlainObject(followed.node)) return "any"
  const label = typeLabel(followed.node)
  const items = followRef(doc, own(followed.node, "items"))
  if (label.startsWith("array") && items.status === "ok" && isPlainObject(items.node)) return `array of ${typeLabel(items.node)}`
  return label
}
