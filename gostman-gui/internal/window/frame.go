package window

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"

	"gostman-gui/internal/appdata"
)

const (
	windowFrameFile    = "window-frame"
	systemFrameSetting = "system"
	customFrameSetting = "custom"
)

type WindowFrame struct {
	Adjustable     bool `json:"adjustable"`
	Frameless      bool `json:"frameless"`
	SystemTitleBar bool `json:"systemTitleBar"`
}

func windowFramePath() string {
	return filepath.Join(appdata.Dir, windowFrameFile)
}

func titleBarIsAdjustable() bool {
	return runtime.GOOS != "darwin"
}

func savedSystemTitleBar() bool {
	content, err := os.ReadFile(windowFramePath())
	return err == nil && strings.TrimSpace(string(content)) == systemFrameSetting
}

func OpensFrameless() bool {
	return titleBarIsAdjustable() && !savedSystemTitleBar()
}

func (c *Controls) WindowFrame() WindowFrame {
	return WindowFrame{Adjustable: titleBarIsAdjustable(), Frameless: c.window.frameless, SystemTitleBar: savedSystemTitleBar()}
}

func (c *Controls) SaveSystemTitleBar(enabled bool) (WindowFrame, error) {
	setting := customFrameSetting
	if enabled {
		setting = systemFrameSetting
	}
	if err := appdata.ReplacePrivateFile(windowFramePath(), []byte(setting)); err != nil {
		return WindowFrame{}, err
	}
	return c.WindowFrame(), nil
}
