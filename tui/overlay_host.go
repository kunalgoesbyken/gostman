package tui

import (
	"strings"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/lipgloss"
	"github.com/charmbracelet/x/ansi"
)

func (a app) overlayKey(msg tea.KeyMsg) (tea.Model, tea.Cmd) {
	next, step := a.overlay.update(msg)
	a.overlay = next
	if next.closed() {
		a.overlay = nil
	}
	if step == nil {
		return a, nil
	}
	return step(a)
}

func (a app) withOverlay(body string) string {
	if a.overlay == nil {
		return body
	}
	return centered(body, a.overlay.view(a.width, a.bodyHeight()), a.width)
}

func centered(base, box string, width int) string {
	if box == "" {
		return base
	}
	rows := strings.Split(base, "\n")
	boxRows := strings.Split(box, "\n")
	left := max(0, (width-lipgloss.Width(box))/2)
	top := max(0, (len(rows)-len(boxRows))/2)
	for index, line := range boxRows {
		if top+index >= len(rows) {
			break
		}
		rows[top+index] = splice(rows[top+index], line, left)
	}
	return strings.Join(rows, "\n")
}

func splice(row, box string, left int) string {
	head := ansi.Truncate(row, left, "")
	head += strings.Repeat(" ", max(0, left-lipgloss.Width(head)))
	return head + ansi.ResetStyle + box + ansi.ResetStyle + ansi.TruncateLeft(row, left+lipgloss.Width(box), "")
}

const (
	panelMaxWidth = 100
	panelMargin   = 2
)

func panelArea(width, height int) (int, int) {
	inner := max(1, min(panelMaxWidth, width-2*panelMargin)-borderSize)
	rows := max(1, height-borderSize-panelMargin)
	return inner, rows
}

func panelBox(lines []string, inner int) string {
	return focused.Width(inner).Render(strings.Join(lines, "\n"))
}

func panelBlock(lines []string, inner, rows int) string {
	return panelBox([]string{block(lines, inner, rows)}, inner)
}
