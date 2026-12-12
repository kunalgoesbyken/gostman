package tui

import tea "github.com/charmbracelet/bubbletea"

type overlay interface {
	update(msg tea.KeyMsg) (overlay, tea.Cmd)
	view(width, height int) string
	keys() string
	closed() bool
}
