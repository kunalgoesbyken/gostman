package tui

import (
	"strings"

	"github.com/charmbracelet/lipgloss"
)

const highlightCapBytes = 256 << 10

var (
	jsonKey     = lipgloss.NewStyle().Foreground(lipgloss.Color("117"))
	jsonString  = lipgloss.NewStyle().Foreground(lipgloss.Color("114"))
	jsonNumber  = lipgloss.NewStyle().Foreground(lipgloss.Color("215"))
	jsonKeyword = lipgloss.NewStyle().Foreground(lipgloss.Color("141"))
)

func isJSONKeyword(word string) bool {
	return word == "true" || word == "false" || word == "null"
}

func isNumberByte(b byte) bool {
	return b >= '0' && b <= '9' || strings.IndexByte("+-.eE", b) >= 0
}

func isLetterByte(b byte) bool {
	return b >= 'a' && b <= 'z' || b >= 'A' && b <= 'Z'
}

func stringEnd(row string, start int) int {
	for i := start + 1; i < len(row); i++ {
		switch row[i] {
		case '\\':
			i++
		case '"':
			return i + 1
		}
	}
	return len(row)
}

func colorJSONRow(row string, vars variableSet) string {
	var out strings.Builder
	for i := 0; i < len(row); {
		if end := vars.tokenEnd(row, i); end > i {
			out.WriteString(vars.plain(row[i:end]))
			i = end
			continue
		}
		b := row[i]
		switch {
		case b == '"':
			end := stringEnd(row, i)
			style := jsonString
			if strings.HasPrefix(strings.TrimLeft(row[end:], " "), ":") {
				style = jsonKey
			}
			out.WriteString(vars.paint(row[i:end], style))
			i = end
		case isNumberByte(b):
			end := i
			for end < len(row) && isNumberByte(row[end]) {
				end++
			}
			out.WriteString(jsonNumber.Render(row[i:end]))
			i = end
		case isLetterByte(b):
			end := i
			for end < len(row) && isLetterByte(row[end]) {
				end++
			}
			if word := row[i:end]; isJSONKeyword(word) {
				out.WriteString(jsonKeyword.Render(word))
			} else {
				out.WriteString(word)
			}
			i = end
		case strings.IndexByte("{}[],:", b) >= 0:
			out.WriteString(dim.Render(string(b)))
			i++
		default:
			out.WriteByte(b)
			i++
		}
	}
	return out.String()
}

func colorJSON(rows []string) []string {
	return colorJSONWith(rows, nil)
}

func colorJSONWith(rows []string, vars variableSet) []string {
	colored := make([]string, len(rows))
	for i, row := range rows {
		colored[i] = colorJSONRow(row, vars)
	}
	return colored
}

func hintItem(item string) string {
	key, label, found := strings.Cut(item, " ")
	if !found {
		return bold.Render(key)
	}
	return bold.Render(key) + " " + dim.Render(label)
}

func hintBar(text string) string {
	var items []string
	for _, group := range strings.Split(text, "  ") {
		for _, item := range strings.Split(group, " · ") {
			if item = strings.TrimSpace(item); item != "" {
				items = append(items, hintItem(item))
			}
		}
	}
	return strings.Join(items, dim.Render(" · "))
}
