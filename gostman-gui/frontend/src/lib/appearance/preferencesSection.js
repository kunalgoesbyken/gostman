import { createStoredState } from '../storage/storage'

const STORAGE_KEY = 'gostman.preferencesSection'

export const SECTION_APPEARANCE = 'appearance'
export const SECTION_THEME = 'theme'
export const SECTION_FONTS = 'fonts'
export const SECTION_REQUESTS = 'requests'
export const SECTION_LANGUAGE = 'language'
export const SECTION_AI = 'ai'
export const SECTION_PRIVACY = 'privacy'
export const SECTION_UPDATES = 'updates'
export const SECTION_DATA = 'data'

export const SECTION_IDS = [SECTION_APPEARANCE, SECTION_THEME, SECTION_FONTS, SECTION_REQUESTS, SECTION_LANGUAGE, SECTION_AI, SECTION_PRIVACY, SECTION_UPDATES, SECTION_DATA]

export const usePreferencesSection = createStoredState(STORAGE_KEY, (source) => ({
  id: SECTION_IDS.includes(source.id) ? source.id : '',
}))

export const selectPreferencesSection = (id) => usePreferencesSection.getState().update({ id })
