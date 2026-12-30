import { create } from 'zustand'
import KEPT_DEFAULTS from '../../../../../responses/defaults.json'
import ENGINE_DEFAULTS from '../../../../../engine/defaults.json'
import { ACCENT_PROPERTIES, CUSTOM_ACCENT, accentProperties } from './accent.js'
import { sanitizeOverrides } from '../shell/chords.js'
import { isHexColor } from './color.js'
import { INTERFACE_BASIC, INTERFACE_FULL, INTERFACE_MODES } from './interfaceModes.js'
import { isPlainObject, omit, parseJSON } from '../dataUtils.js'
import { FONT_SLOTS, applyFont } from './fonts.js'
import { LANGUAGE_VALUES, SYSTEM_LANGUAGE } from '../i18n/languages.js'
import { AUTHOR_LIMIT } from '../request/notes.js'
import { appliedTimeoutMs, waitsForever } from '../request/timeout.js'
import { readStored, writeStored } from '../storage/storage.js'
import { normalizeTagColors } from '../request/tagColors.js'
import { DEFAULT_SIDEBAR_VIEWS, normalizeSidebarViews } from '../tree/sidebarViews.js'
import {
  DEFAULT_PALETTE, EMPTY_CUSTOM_COLORS, EMPTY_METHOD_COLORS, PALETTE_IDS, WINDOW_PROPERTIES, methodStyleSheet, normalizeCustomColors, normalizeMethodColors,
  parseTheme, serializeTheme, themeStyleSheet, windowProperties, windowTone,
} from './themes.js'
import { reportWindowTheme } from './windowTheme.js'
import { TOUR_FINISHED } from '../features/tour.js'
import { PREFERENCES_KEY, SYSTEM_DARK_QUERY, THEMES } from './themeKeys.js'
import { SECTION_APPEARANCE, SECTION_FONTS, SECTION_LANGUAGE, SECTION_REQUESTS, SECTION_THEME } from './preferencesSection.js'

const THEME_STYLE_ID = 'gostman-theme'
const SCHEMA_VERSION = 2
const FIRST_HISTORY_DEFAULT = 50
const SYSTEM_QUERIES = {
  systemIsDark: SYSTEM_DARK_QUERY,
  systemWantsMoreContrast: '(prefers-contrast: more)',
}

export const CONTRASTS = ['system', 'standard', 'more']
export const ACCENTS = ['cyan', 'blue', 'violet', 'pink', 'graphite']
export const TEXT_SCALES = [90, 100, 110, 125]
export const FONT_NAME_LENGTH = 100
export const DENSITIES = ['comfortable', 'compact']
export const RESPONSE_LAYOUTS = ['below', 'right']
export const TAB_PLACEMENTS = ['bar', 'sidebar']
export const HISTORY_VIEW_JOURNAL = 'journal'
const HISTORY_VIEW_REQUESTS = 'requests'
export const HISTORY_VIEWS = [HISTORY_VIEW_JOURNAL, HISTORY_VIEW_REQUESTS]
export const EDITOR_KEYS = ['default', 'vim']
export const EDITOR_KEYS_VIM = 'vim'
export const EDITOR_FONT_SIZES = { min: 10, max: 24 }
export const REQUEST_TIMEOUT_SECONDS = { min: 0, max: 3600 }
export const BUILT_IN_TIMEOUT_SECONDS = ENGINE_DEFAULTS.timeoutSeconds
export const HISTORY_ENTRIES = { min: 10, max: 10000 }
export const HISTORY_CALLS = { min: 1, max: 10000 }
export const KEPT_RESPONSES = { min: 1, max: 100 }
export const KEPT_RESPONSE_MEGABYTES = { min: 1, max: 50 }

const SECTION_DEFAULTS = {
  [SECTION_APPEARANCE]: {
    interfaceMode: INTERFACE_FULL,
    density: 'comfortable',
    responseLayout: 'below',
    tabPlacement: 'bar',
    sidebarViews: DEFAULT_SIDEBAR_VIEWS,
  },
  [SECTION_THEME]: {
    theme: 'system',
    contrast: 'system',
    accent: 'cyan',
    accentColor: '',
    palette: DEFAULT_PALETTE,
    customColors: EMPTY_CUSTOM_COLORS,
    methodColors: EMPTY_METHOD_COLORS,
  },
  [SECTION_FONTS]: {
    textScale: 100,
    interfaceFont: '',
    codeFont: '',
    editorFontSize: 12,
    wrapLines: true,
    editorKeys: 'default',
  },
  [SECTION_REQUESTS]: {
    requestTimeoutSeconds: 0,
    noRequestTimeout: false,
    autoSave: false,
    confirmCloseTab: true,
    historyEntries: KEPT_DEFAULTS.historyEntries,
    historyCalls: 500,
    keepResponses: true,
    keptResponses: KEPT_DEFAULTS.perRequest,
    keptResponseMegabytes: KEPT_DEFAULTS.bodyMegabytes,
    authorName: '',
  },
  [SECTION_LANGUAGE]: {
    language: SYSTEM_LANGUAGE,
  },
}

const CONTROLLED_ELSEWHERE = {
  historyView: HISTORY_VIEW_JOURNAL,
  showInheritedVariables: false,
  tagColors: {},
  shortcuts: {},
  tourStep: 0,
}

const DEFAULT_PREFERENCES = Object.assign({}, CONTROLLED_ELSEWHERE, ...Object.values(SECTION_DEFAULTS))

export const canResetPreferences = (section) => Object.hasOwn(SECTION_DEFAULTS, section)

const oneOf = (allowed) => (value) => allowed.includes(value)
const integerWithin = ({ min, max }) => (value) => Number.isInteger(value) && value >= min && value <= max
const isFlag = (value) => typeof value === 'boolean'
const isPrintable = (text) => [...text].every((character) => character >= ' ' && character !== '\u007f')
const isFontName = (value) => typeof value === 'string' && value === value.trim() && value.length <= FONT_NAME_LENGTH && isPrintable(value)

const isAuthorName = (value) => typeof value === 'string' && value.length <= AUTHOR_LIMIT && isPrintable(value)

const VALIDATORS = {
  theme: oneOf(THEMES),
  contrast: oneOf(CONTRASTS),
  accent: oneOf([...ACCENTS, CUSTOM_ACCENT]),
  palette: oneOf(PALETTE_IDS),
  textScale: oneOf(TEXT_SCALES),
  interfaceFont: isFontName,
  codeFont: isFontName,
  interfaceMode: oneOf(INTERFACE_MODES),
  density: oneOf(DENSITIES),
  responseLayout: oneOf(RESPONSE_LAYOUTS),
  tabPlacement: oneOf(TAB_PLACEMENTS),
  editorFontSize: integerWithin(EDITOR_FONT_SIZES),
  wrapLines: isFlag,
  editorKeys: oneOf(EDITOR_KEYS),
  requestTimeoutSeconds: integerWithin(REQUEST_TIMEOUT_SECONDS),
  noRequestTimeout: isFlag,
  historyEntries: integerWithin(HISTORY_ENTRIES),
  historyCalls: integerWithin(HISTORY_CALLS),
  historyView: oneOf(HISTORY_VIEWS),
  keepResponses: isFlag,
  keptResponses: integerWithin(KEPT_RESPONSES),
  keptResponseMegabytes: integerWithin(KEPT_RESPONSE_MEGABYTES),
  confirmCloseTab: isFlag,
  autoSave: isFlag,
  showInheritedVariables: isFlag,
  language: oneOf(LANGUAGE_VALUES),
  authorName: isAuthorName,
  tourStep: integerWithin({ min: 0, max: TOUR_FINISHED }),
}

const withUsableAccent = (preferences) => (
  preferences.accent === CUSTOM_ACCENT && preferences.accentColor === '' ? { ...preferences, accent: DEFAULT_PREFERENCES.accent } : preferences
)

function normalizePreferences(raw) {
  const source = isPlainObject(raw) ? raw : {}
  const checked = Object.entries(VALIDATORS).map(([name, isValid]) => [name, isValid(source[name]) ? source[name] : DEFAULT_PREFERENCES[name]])
  return withUsableAccent({
    ...Object.fromEntries(checked),
    accentColor: isHexColor(source.accentColor) ? source.accentColor.toLowerCase() : '',
    customColors: normalizeCustomColors(source.customColors),
    methodColors: normalizeMethodColors(source.methodColors),
    tagColors: normalizeTagColors(source.tagColors),
    shortcuts: sanitizeOverrides(source.shortcuts),
    sidebarViews: normalizeSidebarViews(source.sidebarViews),
  })
}

const themeAccent = ({ accent, accentColor }) => (accent === CUSTOM_ACCENT ? accentColor : accent)

const preferredAccent = (accent) => (isHexColor(accent) ? { accent: CUSTOM_ACCENT, accentColor: accent.toLowerCase() } : { accent })

export const themeText = (preferences) => serializeTheme({ ...preferences, accent: themeAccent(preferences) })

export function themeFromText(text) {
  const theme = parseTheme(text, ACCENTS)
  if (!theme) return null
  const { accent, ...colors } = theme
  return accent === undefined ? colors : { ...colors, ...preferredAccent(accent) }
}

const resolveTheme = (theme, systemIsDark) => {
  if (theme === 'system') return systemIsDark ? 'dark' : 'light'
  return theme
}

const resolveContrast = (contrast, systemWantsMoreContrast) => {
  if (contrast === 'system') return systemWantsMoreContrast ? 'more' : 'standard'
  return contrast
}

const readPreferences = () => parseJSON(readStored(PREFERENCES_KEY) ?? '', null)

function withCurrentDefaults(stored) {
  if (!isPlainObject(stored) || stored.version === SCHEMA_VERSION || stored.historyEntries !== FIRST_HISTORY_DEFAULT) return stored
  return omit(stored, 'historyEntries')
}

const writePreferences = (preferences) => writeStored(PREFERENCES_KEY, JSON.stringify({ version: SCHEMA_VERSION, ...preferences }))

export const usePreferencesStore = create((set) => ({
  preferences: normalizePreferences(withCurrentDefaults(readPreferences())),
  systemIsDark: false,
  systemWantsMoreContrast: false,
  update: (patch) => set((state) => ({ preferences: normalizePreferences({ ...state.preferences, ...patch }) })),
  reset: (section) => set((state) => ({ preferences: { ...state.preferences, ...SECTION_DEFAULTS[section] } })),
}))

export const getPreferences = () => usePreferencesStore.getState().preferences

export const updatePreferences = (patch) => usePreferencesStore.getState().update(patch)

export const resetPreferences = (section) => usePreferencesStore.getState().reset(section)

export const usePreferences = () => usePreferencesStore((state) => state.preferences)

export const useIsBasicInterface = () => usePreferencesStore((state) => state.preferences.interfaceMode === INTERFACE_BASIC)

export const hasChosenInterface = () => {
  const stored = readPreferences()
  return isPlainObject(stored) && Object.hasOwn(stored, 'interfaceMode')
}

export const useResolvedTheme = () => usePreferencesStore((state) => resolveTheme(state.preferences.theme, state.systemIsDark))

export const withPreferredTimeout = (request) => {
  const own = request.options?.timeoutMs
  const timeoutMs = appliedTimeoutMs(own, getPreferences())
  return timeoutMs === (own || 0) ? request : { ...request, options: { ...request.options, timeoutMs } }
}

export const withBoundedWait = (request) => {
  const preferences = getPreferences()
  if (!waitsForever(appliedTimeoutMs(request.options?.timeoutMs, preferences))) return request
  const timeoutMs = appliedTimeoutMs(0, { ...preferences, noRequestTimeout: false }) || BUILT_IN_TIMEOUT_SECONDS * 1000
  return { ...request, options: { ...request.options, timeoutMs } }
}

function themeStyleElement() {
  const existing = document.getElementById(THEME_STYLE_ID)
  if (existing) return existing
  const style = document.createElement('style')
  style.id = THEME_STYLE_ID
  return document.head.appendChild(style)
}

function applyThemeColors(root, preferences, mode, contrast) {
  const properties = { ...windowProperties(preferences, mode, contrast), ...accentProperties(preferences) }
  const names = [...WINDOW_PROPERTIES, ...ACCENT_PROPERTIES]
  names.forEach((name) => (properties[name] ? root.style.setProperty(name, properties[name]) : root.style.removeProperty(name)))
  const sheet = [themeStyleSheet(preferences, mode, contrast), methodStyleSheet(preferences.methodColors, mode)].filter(Boolean).join('\n')
  const style = themeStyleElement()
  if (style.textContent !== sheet) style.textContent = sheet
}

function applyToDocument({ preferences, systemIsDark, systemWantsMoreContrast }) {
  const root = document.documentElement
  const mode = resolveTheme(preferences.theme, systemIsDark)
  const contrast = resolveContrast(preferences.contrast, systemWantsMoreContrast)
  root.classList.toggle('dark', windowTone(preferences, mode) === 'dark')
  root.dataset.contrast = contrast
  root.dataset.accent = preferences.accent
  applyThemeColors(root, preferences, mode, contrast)
  root.style.setProperty('--text-scale', preferences.textScale)
  Object.entries(FONT_SLOTS).forEach(([name, slot]) => applyFont(root, slot, preferences[name]))
  root.dataset.density = preferences.density
  root.dataset.responseLayout = preferences.responseLayout
}

function watchSystemSettings() {
  Object.entries(SYSTEM_QUERIES).forEach(([name, query]) => {
    const media = window.matchMedia(query)
    usePreferencesStore.setState({ [name]: media.matches })
    media.addEventListener('change', (event) => usePreferencesStore.setState({ [name]: event.matches }))
  })
}

export function watchPreferences() {
  let reportedTheme = ''
  const sync = (state) => {
    applyToDocument(state)
    const theme = windowTone(state.preferences, resolveTheme(state.preferences.theme, state.systemIsDark))
    if (theme !== reportedTheme) reportWindowTheme(theme)
    reportedTheme = theme
  }
  watchSystemSettings()
  sync(usePreferencesStore.getState())
  usePreferencesStore.subscribe((state, previous) => {
    sync(state)
    if (state.preferences !== previous.preferences) writePreferences(state.preferences)
  })
}
