package window

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/windows"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
	"gostman-gui/internal/appdata"
)

const (
	windowThemeFile    = "window-theme"
	defaultWindowTheme = "dark"
)

type windowTheme struct {
	background options.RGBA
	frame      windows.Theme
	applyFrame func(context.Context)
}

var windowThemes = map[string]windowTheme{
	"dark":  {background: options.RGBA{R: 3, G: 7, B: 17, A: 1}, frame: windows.Dark, applyFrame: wailsruntime.WindowSetDarkTheme},
	"light": {background: options.RGBA{R: 255, G: 255, B: 255, A: 1}, frame: windows.Light, applyFrame: wailsruntime.WindowSetLightTheme},
}

func windowThemePath() string {
	return filepath.Join(appdata.Dir, windowThemeFile)
}

func savedWindowTheme() windowTheme {
	content, err := os.ReadFile(windowThemePath())
	if err != nil {
		return windowThemes[defaultWindowTheme]
	}
	if theme, known := windowThemes[strings.TrimSpace(string(content))]; known {
		return theme
	}
	return windowThemes[defaultWindowTheme]
}

func (w *Window) WindowsOptions() *windows.Options {
	options := &windows.Options{Theme: w.theme.frame, WebviewUserDataPath: webviewUserDataFolder()}
	if supportsSystemBackdrop() {
		options.WindowIsTranslucent = true
		options.BackdropType = windows.Mica
	}
	return options
}

func (w *Window) applyWindowTheme(theme windowTheme) {
	theme.applyFrame(w.core.Context())
	wailsruntime.WindowSetBackgroundColour(w.core.Context(), theme.background.R, theme.background.G, theme.background.B, theme.background.A)
}

func (c *Controls) SaveWindowTheme(name string) error {
	theme, known := windowThemes[name]
	if !known {
		return fmt.Errorf("unknown window theme %q", name)
	}
	c.window.applyWindowTheme(theme)
	return appdata.ReplacePrivateFile(windowThemePath(), []byte(name))
}

func (w *Window) BackgroundColour() *options.RGBA {
	return &w.theme.background
}
