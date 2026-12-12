package tui

import (
	"github.com/atotto/clipboard"
	tea "github.com/charmbracelet/bubbletea"
	"github.com/muesli/termenv"
)

type copiedMsg struct {
	label string
	err   error
}

func copyText(text, label string) tea.Cmd {
	return func() tea.Msg {
		termenv.Copy(text)
		return copiedMsg{label: label, err: clipboard.WriteAll(text)}
	}
}
