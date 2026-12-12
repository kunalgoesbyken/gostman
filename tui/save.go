package tui

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"

	tea "github.com/charmbracelet/bubbletea"
)

const (
	saveDirectory   = "."
	saveFileMode    = 0o600
	maxSaveAttempts = 1000
)

type noticeMsg string

func saveBody(body rawBody) tea.Cmd {
	return func() tea.Msg {
		data, err := body.data()
		if err != nil {
			return noticeMsg("save failed: " + err.Error())
		}
		path, err := writeUnique(saveDirectory, body.fileStem(), body.extension(), data)
		if err != nil {
			return noticeMsg("save failed: " + err.Error())
		}
		return noticeMsg("saved " + path)
	}
}

func writeUnique(directory, stem, extension string, data []byte) (string, error) {
	for attempt := range maxSaveAttempts {
		path := filepath.Join(directory, numbered(stem, attempt)+"."+extension)
		file, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, saveFileMode)
		if errors.Is(err, os.ErrExist) {
			continue
		}
		if err != nil {
			return "", err
		}
		_, writeErr := file.Write(data)
		return path, errors.Join(writeErr, file.Close())
	}
	return "", fmt.Errorf("%d files named %s already exist", maxSaveAttempts, stem)
}

func numbered(stem string, attempt int) string {
	if attempt == 0 {
		return stem
	}
	return fmt.Sprintf("%s-%d", stem, attempt)
}
