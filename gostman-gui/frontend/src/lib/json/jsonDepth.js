import { GRAPHQL_METHOD } from '../data/exportFields'
import { MCP_METHOD } from '../mcp/mcp'
import { RESPONSE_TEXT } from '../response/responseText'

const DEPTH_ALL = 'all'

const JSON_EXPANDED_DEPTH = 2
const ENVELOPE_EXPANDED_DEPTH = 3
const ENVELOPED_METHODS = new Set([MCP_METHOD, GRAPHQL_METHOD])

const DEPTH_LEVELS = ['1', '2', '3', '4']
const DEEPEST_DEFAULT = Number(DEPTH_LEVELS[DEPTH_LEVELS.length - 1])
export const DEPTH_SETTINGS = [...DEPTH_LEVELS, DEPTH_ALL]

export const isDepthSetting = (setting) => DEPTH_SETTINGS.includes(setting)

export const depthOfSetting = (setting) => (setting === DEPTH_ALL ? Infinity : Number(setting))

export const settingOfDepth = (depth) => (depth === Infinity ? DEPTH_ALL : String(depth))

export const depthLabel = (setting) => (setting === DEPTH_ALL ? RESPONSE_TEXT.tree.allLevels : RESPONSE_TEXT.tree.level(Number(setting)))

export const appDefaultDepth = (method) => (ENVELOPED_METHODS.has(method) ? ENVELOPE_EXPANDED_DEPTH : JSON_EXPANDED_DEPTH)

const isWrapper = (value) => value !== null && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 1

const wrapperLevels = (value) => {
  let levels = 0
  for (let node = value; isWrapper(node) && levels < DEEPEST_DEFAULT; node = Object.values(node)[0]) levels += 1
  return levels
}

export const responseDefaultDepth = (method, body) => Math.min(appDefaultDepth(method) + wrapperLevels(body), DEEPEST_DEFAULT)

export const requestDepth = (setting, defaultDepth) => (isDepthSetting(setting) ? depthOfSetting(setting) : defaultDepth)
