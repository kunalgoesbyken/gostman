package tui

import (
	tea "github.com/charmbracelet/bubbletea"
)

const caret = "▏"

type queryInput struct {
	text string
}

func (q queryInput) edit(msg tea.KeyMsg) (queryInput, bool) {
	if msg.Alt {
		return q, false
	}
	switch msg.Type {
	case tea.KeyRunes:
		q.text += inline(string(msg.Runes))
	case tea.KeySpace:
		q.text += " "
	case tea.KeyBackspace:
		runes := []rune(q.text)
		if len(runes) == 0 {
			return q, false
		}
		q.text = string(runes[:len(runes)-1])
	case tea.KeyCtrlU:
		q.text = ""
	default:
		return q, false
	}
	return q, true
}

func (q queryInput) line(prompt string, active bool) string {
	line := accent.Render(prompt) + clean(q.text)
	if active {
		line += accent.Render(caret)
	}
	return line
}
