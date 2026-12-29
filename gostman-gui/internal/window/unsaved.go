package window

import (
	"context"

	"gostman-gui/internal/core"
)

const (
	unsavedTitle   = "Changes are not saved"
	unsavedMessage = "Some changes could not be saved yet. If you quit now, they are lost. Quit anyway?"
)

func (c *Controls) SetUnsavedWork(unsaved bool) {
	c.window.unsaved.Store(unsaved)
}

func (w *Window) keepsOpenForUnsavedWork(ctx context.Context) bool {
	if !w.unsaved.Load() {
		return false
	}
	agreed, err := core.Ask(ctx, unsavedTitle, unsavedMessage)
	return err == nil && !agreed
}

func (w *Window) BeforeClose(ctx context.Context) bool {
	if w.keepsOpenForUnsavedWork(ctx) {
		w.core.QuitCancelled()
		return true
	}
	return w.rememberWindow(ctx)
}

func (w *Window) ClearUnsaved() {
	w.unsaved.Store(false)
}
