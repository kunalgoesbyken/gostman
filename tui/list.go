package tui

import (
	"fmt"
	"strconv"

	"github.com/charmbracelet/lipgloss"
	"github.com/kunalgoesbyken/gostman/runner"
)

const (
	listPage     = 10
	statusColumn = 5
	detailColumn = 9
)

type picker struct {
	cursor int
}

func (p picker) key(name string, total int) picker {
	switch name {
	case "j", "down":
		p.cursor++
	case "k", "up":
		p.cursor--
	case "pgdown":
		p.cursor += listPage
	case "pgup":
		p.cursor -= listPage
	case "g", "home":
		p.cursor = 0
	case "G", "end":
		p.cursor = total - 1
	}
	p.cursor = max(0, min(p.cursor, total-1))
	return p
}

type resultRow struct {
	lead   string
	method string
	name   string
	status string
	detail string
	below  []string
}

func selectRow(line string, width int, selected bool) string {
	if selected {
		return cursorBusy.Render(pad(clean(line), width))
	}
	return fit(line, width)
}

func (r resultRow) line(width int, selected bool) string {
	method := padMethod(clean(r.method))
	if !selected {
		method = methodStyle(clean(r.method)).Render(method)
	}
	right := pad(r.status, statusColumn) + " " + pad(r.detail, detailColumn)
	left := r.lead + " " + method + " " + clean(r.name)
	room := max(0, width-lipgloss.Width(right)-1)
	return selectRow(pad(left, room)+" "+right, width, selected)
}

func (r resultRow) lines(width int, selected bool) []string {
	rows := []string{r.line(width, selected)}
	for _, below := range r.below {
		rows = append(rows, fit(below, width))
	}
	return rows
}

func renderRows(rows []resultRow, cursor, width, height int) []string {
	var shown []string
	last := 0
	for index, row := range rows {
		shown = append(shown, row.lines(width, index == cursor)...)
		if index == cursor {
			last = len(shown) - 1
		}
	}
	return window(shown, scrollOffset(last, height, len(shown)), height)
}

func outcomeStatus(outcome runner.Outcome) string {
	switch {
	case outcome.Response.StatusCode > 0:
		return statusStyle(outcome.Response.StatusCode).Render(strconv.Itoa(outcome.Response.StatusCode))
	case outcome.Result.IsSkipped():
		return warn.Render("skip")
	}
	return bad.Render("err")
}

func outcomeDuration(outcome runner.Outcome) string {
	if outcome.Result.IsSkipped() {
		return ""
	}
	return dim.Render(fmt.Sprintf("%d ms", outcome.Result.DurationMs))
}
