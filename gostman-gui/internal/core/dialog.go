package core

import (
	"context"

	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const (
	answerYes = "Yes"
	answerNo  = "No"
)

func Ask(ctx context.Context, title, message string) (bool, error) {
	answer, err := wailsruntime.MessageDialog(ctx, wailsruntime.MessageDialogOptions{
		Type:          wailsruntime.QuestionDialog,
		Title:         title,
		Message:       message,
		Buttons:       []string{answerYes, answerNo},
		DefaultButton: answerNo,
		CancelButton:  answerNo,
	})
	return answer == answerYes, err
}

func (c *Core) Agrees(title, message string) (bool, error) {
	return Ask(c.Context(), title, message)
}
