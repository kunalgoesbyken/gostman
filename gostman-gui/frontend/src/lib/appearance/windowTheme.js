import { isDesktopApp } from '../shell/platform.js'

export function reportWindowTheme(theme) {
  if (!isDesktopApp()) return
  import('../../../wailsjs/go/window/Controls.js').then(({ SaveWindowTheme }) => SaveWindowTheme(theme)).catch(() => {})
}
