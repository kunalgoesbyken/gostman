import { withoutBom } from "../lib/json/bom"
import { PREFERENCES_KEY, SYSTEM_DARK_QUERY, THEMES } from "../lib/appearance/themeKeys"

const listeners = new Set()

function readPreferences() {
  try {
    return JSON.parse(withoutBom(localStorage.getItem(PREFERENCES_KEY) ?? "")) || {}
  } catch {
    return {}
  }
}

export function readTheme() {
  const { theme } = readPreferences()
  return THEMES.includes(theme) ? theme : "system"
}

export const serverTheme = () => "system"

const isDark = (choice) => choice === "dark" || (choice === "system" && matchMedia(SYSTEM_DARK_QUERY).matches)

const applyTheme = () => document.documentElement.classList.toggle("dark", isDark(readTheme()))

export function writeTheme(choice) {
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ ...readPreferences(), theme: choice }))
  } catch {
    return
  }
  applyTheme()
  listeners.forEach((listener) => listener())
}

export function subscribeTheme(listener) {
  const media = matchMedia(SYSTEM_DARK_QUERY)
  const onStorage = (event) => {
    if (event.key !== PREFERENCES_KEY) return
    applyTheme()
    listener()
  }
  listeners.add(listener)
  media.addEventListener("change", applyTheme)
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(listener)
    media.removeEventListener("change", applyTheme)
    window.removeEventListener("storage", onStorage)
  }
}
