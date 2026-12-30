const APPLE_PLATFORMS = ['mac', 'iphone', 'ipad']

export const browserPlatform = () => navigator.userAgentData?.platform || navigator.platform || ''

const platformName = () => browserPlatform().toLowerCase()

let applePlatform

export const isApplePlatform = () => (applePlatform ??= APPLE_PLATFORMS.some((name) => platformName().includes(name)))

export const isDesktopApp = () => typeof window !== 'undefined' && Boolean(window.go)

export const isMissingHere = (platforms) => Boolean(platforms) && platforms.includes('desktop') && !platforms.includes('web') && !isDesktopApp()

export const shortcutLabel = (key) => (isApplePlatform() ? `⌘${key}` : `Ctrl+${key}`)
