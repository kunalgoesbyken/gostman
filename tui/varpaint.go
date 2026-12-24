package tui

import (
	"encoding/json"
	"strings"

	"github.com/charmbracelet/lipgloss"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/engine/fallback"
	"github.com/kunalgoesbyken/gostman/runner"
)

const (
	tokenOpen  = "{{"
	tokenClose = "}}"
	nullJSON   = "null"
)

type variableSet map[string]bool

func variableScope(session *runner.Session) func(runner.Request) variableSet {
	return func(request runner.Request) variableSet {
		set := variableSet{}
		set.addAll(session.Variables())
		set.addAll(session.Resolved())
		set.addAll(request.OwnVariables())
		for _, folder := range request.Lineage {
			set.addFolder(folder.Variables)
		}
		return set
	}
}

func (s variableSet) addAll(values map[string]string) {
	for name := range values {
		s[name] = true
	}
}

func (s variableSet) addFolder(text string) {
	var values map[string]json.RawMessage
	if json.Unmarshal([]byte(text), &values) != nil {
		return
	}
	for name, value := range values {
		if string(value) != nullJSON {
			s[name] = true
		}
	}
}

func tokenName(token string) string {
	return strings.TrimSpace(token[len(tokenOpen) : len(token)-len(tokenClose)])
}

func (s variableSet) defined(name string) bool {
	if s[name] {
		return true
	}
	if asked, prompt := engine.PromptName(name); prompt {
		return s[asked]
	}
	inner := engine.UnencodedName(name)
	return s[inner] || engine.IsDynamicVariable(inner) || fallback.Has(inner)
}

func (s variableSet) style(token string) lipgloss.Style {
	if s.defined(tokenName(token)) {
		return accent
	}
	return bad
}

func (s variableSet) tokenEnd(text string, at int) int {
	if s == nil || !strings.HasPrefix(text[at:], tokenOpen) {
		return at
	}
	spans := engine.PlaceholderSpans(text[at:])
	if len(spans) == 0 || spans[0][0] != 0 {
		return at
	}
	return at + spans[0][1]
}

func paintPart(text string, style lipgloss.Style) string {
	if text == "" {
		return ""
	}
	return style.Render(text)
}

func (s variableSet) paint(text string, base lipgloss.Style) string {
	if s == nil {
		return base.Render(text)
	}
	var out strings.Builder
	last := 0
	for _, span := range engine.PlaceholderSpans(text) {
		token := text[span[0]:span[1]]
		out.WriteString(paintPart(text[last:span[0]], base))
		out.WriteString(s.style(token).Render(token))
		last = span[1]
	}
	out.WriteString(paintPart(text[last:], base))
	return out.String()
}

func (s variableSet) plain(text string) string {
	return s.paint(text, lipgloss.NewStyle())
}

func (s variableSet) plainRows(rows []string) []string {
	painted := make([]string, len(rows))
	for i, row := range rows {
		painted[i] = s.plain(row)
	}
	return painted
}
