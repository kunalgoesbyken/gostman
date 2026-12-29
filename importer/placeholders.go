package importer

import (
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
)

func walkPlaceholders(text string, literal func(string), placeholder func(raw, name string)) {
	if !strings.Contains(text, variableOpen) {
		literal(text)
		return
	}
	rest := 0
	for _, span := range engine.PlaceholderSpans(text) {
		if span[0] > rest {
			literal(text[rest:span[0]])
		}
		raw := text[span[0]:span[1]]
		placeholder(raw, strings.TrimSpace(raw[len(variableOpen):len(raw)-len(variableClose)]))
		rest = span[1]
	}
	if rest < len(text) {
		literal(text[rest:])
	}
}

func mapPlaceholders(text string, transform func(name string) string) string {
	var out strings.Builder
	walkPlaceholders(text, func(literal string) { out.WriteString(literal) }, func(_, name string) { out.WriteString(transform(name)) })
	return out.String()
}

func mapOutsideVariables(text string, transform func(string) string) string {
	var out strings.Builder
	walkPlaceholders(text, func(literal string) { out.WriteString(transform(literal)) }, func(raw, _ string) { out.WriteString(raw) })
	return out.String()
}
