package tui

import "github.com/charmbracelet/lipgloss"

var (
	dim         lipgloss.Style
	bold        = lipgloss.NewStyle().Bold(true)
	accent      lipgloss.Style
	good        lipgloss.Style
	warn        lipgloss.Style
	bad         lipgloss.Style
	activeTab   lipgloss.Style
	cursorBusy  lipgloss.Style
	cursorIdle  lipgloss.Style
	frame       lipgloss.Style
	focused     lipgloss.Style
	jsonKey     lipgloss.Style
	jsonString  lipgloss.Style
	jsonNumber  lipgloss.Style
	jsonKeyword lipgloss.Style
	jsonPunct   lipgloss.Style

	methodStyles = map[string]lipgloss.Style{}
	methodOther  lipgloss.Style
)

func init() { applyTheme(themes[0].palette) }

func (l look) style() lipgloss.Style {
	style := lipgloss.NewStyle().Bold(l.bold).Faint(l.faint).Reverse(l.reverse).Underline(l.underline)
	if l.fg != nil {
		style = style.Foreground(l.fg)
	}
	if l.bg != nil {
		style = style.Background(l.bg)
	}
	return style
}

func (e edge) style() lipgloss.Style {
	style := lipgloss.NewStyle().Border(e.shape)
	if e.color != nil {
		style = style.BorderForeground(e.color)
	}
	return style
}

func applyTheme(p palette) {
	dim, accent, good, warn, bad = p.dim.style(), p.accent.style(), p.good.style(), p.warn.style(), p.bad.style()
	activeTab, cursorBusy, cursorIdle = p.tab.style(), p.cursorBusy.style(), p.cursorIdle.style()
	frame, focused = p.border.style(), p.focusBorder.style()
	jsonKey, jsonString, jsonNumber = p.jsonKey.style(), p.jsonString.style(), p.jsonNumber.style()
	jsonKeyword, jsonPunct = p.jsonKeyword.style(), p.jsonPunct.style()
	methodStyles = make(map[string]lipgloss.Style, len(p.methods))
	for method, l := range p.methods {
		methodStyles[method] = l.style()
	}
	methodOther = p.methodOther.style()
}

func methodStyle(method string) lipgloss.Style {
	if style, known := methodStyles[method]; known {
		return style
	}
	return methodOther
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
