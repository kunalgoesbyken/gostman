package tui

import (
	"strings"
	"unicode"

	"github.com/charmbracelet/lipgloss"
	"github.com/charmbracelet/x/ansi"
	"github.com/kunalgoesbyken/gostman/runner/report"
)

func clean(text string) string {
	printable := report.Printable(strings.ReplaceAll(ansi.Strip(text), "\r\n", "\n"))
	return strings.Map(func(r rune) rune {
		if unicode.Is(unicode.Bidi_Control, r) {
			return -1
		}
		return r
	}, printable)
}

func fit(text string, width int) string {
	if width <= 0 {
		return ""
	}
	return ansi.Truncate(text, width, "…")
}

func lines(text string) []string {
	return strings.Split(strings.TrimRight(clean(text), "\n"), "\n")
}

func window(rows []string, offset, height int) []string {
	if height <= 0 {
		return nil
	}
	offset = max(0, min(offset, max(0, len(rows)-height)))
	return rows[offset:min(len(rows), offset+height)]
}

func block(rows []string, width, height int) string {
	shown := make([]string, 0, height)
	for _, row := range window(rows, 0, height) {
		shown = append(shown, fit(row, width))
	}
	for len(shown) < height {
		shown = append(shown, "")
	}
	return strings.Join(shown, "\n")
}

func inline(text string) string {
	return strings.ReplaceAll(strings.ReplaceAll(clean(text), "\t", tabAsSpaces), "\n", " ")
}

func flat(text string) string { return strings.Join(strings.Fields(clean(text)), " ") }

func pad(text string, width int) string {
	text = fit(text, width)
	return text + strings.Repeat(" ", max(0, width-lipgloss.Width(text)))
}

func wrap(text string, width, limit int) []string {
	if width <= 0 || limit <= 0 || text == "" {
		return nil
	}
	rows := strings.Split(ansi.Wrap(text, width, ""), "\n")
	if len(rows) > limit {
		rows = rows[:limit]
		rows[limit-1] = fit(rows[limit-1]+"…", width)
	}
	return rows
}

func padded(rows []string, width, height int) []string {
	column := make([]string, height)
	for i := range column {
		text := ""
		if i < len(rows) {
			text = rows[i]
		}
		column[i] = pad(text, width)
	}
	return column
}

func styled(rows []string, style lipgloss.Style) []string {
	for i, row := range rows {
		rows[i] = style.Render(row)
	}
	return rows
}
