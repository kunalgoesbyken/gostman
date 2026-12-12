package tui

import (
	"strings"

	"github.com/charmbracelet/lipgloss"
)

const hintGap = 2

type matchRow struct {
	label   string
	leadLen int
	lead    lipgloss.Style
	hint    string
	marked  map[int]bool
}

type cellKind struct {
	lead   bool
	marked bool
}

func (r matchRow) render(width int, selected bool) string {
	label := fit(r.label, width)
	room := width - lipgloss.Width(label)
	hint := fit(r.hint, max(0, room-hintGap))
	fill := strings.Repeat(" ", max(0, room-lipgloss.Width(hint)))
	if selected {
		return r.cells(label, selected) + cursorBusy.Render(fill+hint)
	}
	return r.cells(label, selected) + fill + dim.Render(hint)
}

func (r matchRow) cells(label string, selected bool) string {
	var out, run strings.Builder
	var current cellKind
	flush := func() {
		if run.Len() > 0 {
			out.WriteString(r.style(current, selected).Render(run.String()))
			run.Reset()
		}
	}
	for index, character := range []rune(label) {
		kind := cellKind{lead: index < r.leadLen, marked: r.marked[index]}
		if kind != current {
			flush()
			current = kind
		}
		run.WriteRune(character)
	}
	flush()
	return out.String()
}

func (r matchRow) style(kind cellKind, selected bool) lipgloss.Style {
	base := lipgloss.NewStyle()
	switch {
	case selected:
		base = cursorBusy
	case kind.lead:
		base = r.lead
	}
	if !kind.marked {
		return base
	}
	if selected {
		return base.Underline(true)
	}
	return accent
}
