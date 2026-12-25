package window

import (
	"sync"
	"sync/atomic"

	"gostman-gui/internal/core"
)

const MaxSide = 16384

type Window struct {
	core      *core.Core
	frameless bool
	theme     windowTheme

	savedWindow    windowState
	hasSavedWindow bool
	windowRestore  sync.Once

	unsaved atomic.Bool
}

func New(app *core.Core) *Window {
	w := &Window{core: app, frameless: OpensFrameless(), theme: savedWindowTheme()}
	w.savedWindow, w.hasSavedWindow = loadWindowState()
	return w
}

func (w *Window) Frameless() bool {
	return w.frameless
}

type Controls struct {
	window *Window
}

func NewControls(w *Window) *Controls {
	return &Controls{window: w}
}
