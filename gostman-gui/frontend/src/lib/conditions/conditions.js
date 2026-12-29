import catalogue from '../../../../../engine/conditions.json'
import { CONDITIONS_TEXT as TEXT } from './conditionsText'
import { wholeNumber } from '../wholeNumber'

export const CONDITIONS_NONE = catalogue.none
export const CONDITIONS_CUSTOM = catalogue.custom
export const CONDITIONS_LIMITS = Object.freeze({ ...catalogue.limits })
export const CONDITIONS_INHERIT = ''
const OPTION_KEY = 'conditions'

export const NO_CONDITIONS = Object.freeze({ preset: CONDITIONS_INHERIT, latencyMs: 0, downKbps: 0, upKbps: 0, dropRate: 0 })

const PRESETS = new Map(catalogue.presets.map((preset) => [preset.id, preset]))

export const PRESET_IDS = Object.freeze(catalogue.presets.map(({ id }) => id))

export const presetLabel = (id) => TEXT.presets[id] ?? id

const isKnown = (preset) => preset === CONDITIONS_NONE || preset === CONDITIONS_CUSTOM || PRESETS.has(preset)

export function normalizeNetworkConditions(raw) {
  const preset = typeof raw?.preset === 'string' && isKnown(raw.preset) ? raw.preset : CONDITIONS_INHERIT
  if (preset !== CONDITIONS_CUSTOM) return { ...NO_CONDITIONS, preset }
  return {
    preset,
    latencyMs: wholeNumber(raw.latencyMs, 0, CONDITIONS_LIMITS.latencyMs),
    downKbps: wholeNumber(raw.downKbps, 0, CONDITIONS_LIMITS.kbps),
    upKbps: wholeNumber(raw.upKbps, 0, CONDITIONS_LIMITS.kbps),
    dropRate: wholeNumber(raw.dropRate, 0, CONDITIONS_LIMITS.dropRate),
  }
}

export const isConditionsSet = (conditions) => normalizeNetworkConditions(conditions).preset !== CONDITIONS_INHERIT

export function profileOf(conditions) {
  const { preset, latencyMs, downKbps, upKbps, dropRate } = normalizeNetworkConditions(conditions)
  if (preset === CONDITIONS_CUSTOM) return { preset, latencyMs, downKbps, upKbps, dropRate, offline: false }
  const named = PRESETS.get(preset)
  return { preset, latencyMs: named?.latencyMs ?? 0, downKbps: named?.downKbps ?? 0, upKbps: named?.upKbps ?? 0, dropRate: named?.dropRate ?? 0, offline: Boolean(named?.offline) }
}

const speedText = (kbps) => (kbps > 0 ? TEXT.speed(kbps) : TEXT.unlimited)

export function conditionsSummary(profile) {
  if (profile.offline) return TEXT.offlineSummary
  return TEXT.summary(profile.latencyMs, speedText(profile.downKbps), speedText(profile.upKbps), profile.dropRate)
}

export const conditionsName = (preset) => (preset === CONDITIONS_CUSTOM ? TEXT.custom : presetLabel(preset))

export function conditionsChoices(unsetLabel) {
  return [
    { value: CONDITIONS_INHERIT, label: unsetLabel },
    { value: CONDITIONS_NONE, label: TEXT.none },
    ...PRESET_IDS.map((id) => ({ value: id, label: presetLabel(id) })),
    { value: CONDITIONS_CUSTOM, label: TEXT.custom },
  ]
}

export function withPreset(conditions, preset) {
  if (preset !== CONDITIONS_CUSTOM) return { ...NO_CONDITIONS, preset }
  return normalizeNetworkConditions({ ...profileOf(conditions), preset })
}

export function optionsWithConditions(options, conditions) {
  const kept = Object.fromEntries(Object.entries(options).filter(([name]) => name !== OPTION_KEY))
  return isConditionsSet(conditions) ? { ...kept, [OPTION_KEY]: normalizeNetworkConditions(conditions) } : kept
}

export const applyConditionsOverride = (request, override) => (
  isConditionsSet(override) ? { ...request, options: optionsWithConditions(request.options, override) } : request
)
