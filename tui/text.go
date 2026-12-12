package tui

import (
	"strings"
	"unicode"

	"github.com/charmbracelet/x/ansi"
)

func clean(text string) string {
	stripped := ansi.Strip(text)
	return strings.Map(func(r rune) rune {
		if r == '\n' || r == '\t' {
			return r
		}
		if unicode.IsControl(r) || unicode.Is(unicode.Bidi_Control, r) {
			return -1
		}
		return r
	}, strings.ReplaceAll(stripped, "\r\n", "\n"))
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
