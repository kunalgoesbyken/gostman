package tui

import "github.com/charmbracelet/lipgloss"

var (
	dim      = lipgloss.NewStyle().Foreground(lipgloss.Color("244"))
	bold     = lipgloss.NewStyle().Bold(true)
	accent   = lipgloss.NewStyle().Foreground(lipgloss.Color("39")).Bold(true)
	good     = lipgloss.NewStyle().Foreground(lipgloss.Color("42"))
	warn     = lipgloss.NewStyle().Foreground(lipgloss.Color("214"))
	bad      = lipgloss.NewStyle().Foreground(lipgloss.Color("203"))
	activeTab  = lipgloss.NewStyle().Background(lipgloss.Color("39")).Foreground(lipgloss.Color("16")).Bold(true)
	cursorBusy = lipgloss.NewStyle().Background(lipgloss.Color("39")).Foreground(lipgloss.Color("16")).Bold(true)
	cursorIdle = lipgloss.NewStyle().Background(lipgloss.Color("238")).Foreground(lipgloss.Color("252"))
	frame    = lipgloss.NewStyle().Border(lipgloss.RoundedBorder()).BorderForeground(lipgloss.Color("240"))
	focused  = frame.BorderForeground(lipgloss.Color("39"))
)

var methodColors = map[string]string{
	"GET": "42", "POST": "214", "PUT": "39", "PATCH": "141", "DELETE": "203", "HEAD": "244", "OPTIONS": "244",
}

func methodStyle(method string) lipgloss.Style {
	color, known := methodColors[method]
	if !known {
		color = "250"
	}
	return lipgloss.NewStyle().Foreground(lipgloss.Color(color)).Bold(true)
}

func statusStyle(code int) lipgloss.Style {
	switch {
	case code >= 500:
		return bad
	case code >= 400:
		return warn
	case code >= 200 && code < 400:
		return good
	}
	return dim
}
