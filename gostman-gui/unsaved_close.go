package main

import (
	"context"

	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const (
	unsavedTitle   = "Changes are not saved"
	unsavedMessage = "Some changes could not be saved yet. If you quit now, they are lost. Quit anyway?"
)

func (a *App) SetUnsavedWork(unsaved bool) {
	a.unsaved.Store(unsaved)
}

func (a *App) keepsOpenForUnsavedWork(ctx context.Context) bool {
	if !a.unsaved.Load() {
		return false
	}
	answer, err := wailsruntime.MessageDialog(ctx, wailsruntime.MessageDialogOptions{
		Type:          wailsruntime.QuestionDialog,
		Title:         unsavedTitle,
		Message:       unsavedMessage,
		Buttons:       []string{answerYes, answerNo},
		DefaultButton: answerNo,
		CancelButton:  answerNo,
	})
	return err == nil && answer != answerYes
}

func (a *App) beforeClose(ctx context.Context) bool {
	if a.keepsOpenForUnsavedWork(ctx) {
		return true
	}
	return a.rememberWindow(ctx)
}
