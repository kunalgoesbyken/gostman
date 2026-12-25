package window

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"

	"github.com/wailsapp/wails/v2/pkg/options"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
	"gostman-gui/internal/appdata"
)

const (
	windowStateFile = "window-state.json"
	defaultWidth    = 1280
	defaultHeight   = 820
)

type windowState struct {
	Left      int  `json:"left"`
	Top       int  `json:"top"`
	Width     int  `json:"width"`
	Height    int  `json:"height"`
	Maximised bool `json:"maximised,omitempty"`
}

func (s windowState) rect() windowRect {
	return windowRect{Left: s.Left, Top: s.Top, Right: s.Left + s.Width, Bottom: s.Top + s.Height}
}

func windowStateOf(rect windowRect, maximised bool) windowState {
	return windowState{Left: rect.Left, Top: rect.Top, Width: rect.width(), Height: rect.height(), Maximised: maximised}
}

func windowStatePath() string {
	return filepath.Join(appdata.Dir, windowStateFile)
}

func loadWindowState() (windowState, bool) {
	content, err := os.ReadFile(windowStatePath())
	if err != nil {
		return windowState{}, false
	}
	var state windowState
	if json.Unmarshal(content, &state) != nil || !plausibleWindow(state.rect()) {
		return windowState{}, false
	}
	return state, true
}

func writeWindowState(state windowState) error {
	content, err := json.Marshal(state)
	if err != nil {
		return err
	}
	return appdata.ReplacePrivateFile(windowStatePath(), content)
}

func startingWindow(state windowState, remembered bool) (width, height int, start options.WindowStartState) {
	if !remembered {
		return defaultWidth, defaultHeight, options.Normal
	}
	if state.Maximised && startsMaximised {
		start = options.Maximised
	}
	if placesBeforeShow {
		return defaultWidth, defaultHeight, start
	}
	return state.Width, state.Height, start
}

func (w *Window) restoreWindow() {
	defer func() { _ = recover() }()
	w.windowRestore.Do(func() {
		trackWindow(w.core.Context())
		if w.hasSavedWindow {
			placeWindow(w.core.Context(), w.savedWindow)
		}
	})
}

func (w *Window) RestoreEarly() {
	if placesBeforeShow {
		w.restoreWindow()
	}
}

func (w *Window) RestoreOnceShown(context.Context) {
	if !placesBeforeShow {
		w.restoreWindow()
	}
}

func (w *Window) rememberWindow(ctx context.Context) bool {
	defer func() { _ = recover() }()
	if wailsruntime.WindowIsFullscreen(ctx) {
		return false
	}
	state, known := currentWindow(ctx, w.savedWindow, w.hasSavedWindow)
	if known {
		_ = writeWindowState(state)
	}
	return false
}

func (w *Window) StartingWindow() (width, height int, start options.WindowStartState) {
	return startingWindow(w.savedWindow, w.hasSavedWindow)
}
