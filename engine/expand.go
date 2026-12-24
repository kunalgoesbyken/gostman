package engine

import (
	"net/url"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine/dynamic"
	"github.com/kunalgoesbyken/gostman/engine/fallback"
	"github.com/kunalgoesbyken/gostman/locales"
)

const (
	promptPrefix  = "?"
	dynamicPrefix = "$"
)

type Expansion struct {
	substitution *substitution
}

func NewExpansion(variables string) (*Expansion, error) {
	substitution, err := newSubstitution(variables)
	if err != nil {
		return nil, err
	}
	substitution.readingFiles(refusing(errFilesHTTPOnly))
	return &Expansion{substitution}, nil
}

func (e *Expansion) Text(input string) string {
	return e.substitution.apply(input)
}

func (e *Expansion) Headers(raw string, auth Auth) ([]HeaderEntry, error) {
	pairs, err := parsePairs(raw)
	if err != nil {
		return nil, locales.Wrap(locales.EngineRequestHeadersInvalid, nil, err)
	}
	pairs, err = applyAuth(auth, e.Text, substitutePairs(pairs, e.Text), &url.URL{})
	if err != nil {
		return nil, err
	}

	entries := make([]HeaderEntry, 0, len(pairs))
	for _, header := range pairs {
		entries = append(entries, HeaderEntry{Key: header.key, Value: header.value})
	}
	return entries, nil
}

func (e *Expansion) PlainHeaders(raw string) map[string]bool {
	plain := map[string]bool{}
	rows, err := parseRows(raw)
	if err != nil {
		return plain
	}
	secret := map[string]bool{}
	for _, row := range enabledRows(rows) {
		name := headerName(e.Text(row.key))
		secret[name] = secret[name] || !row.plain
		plain[name] = !secret[name]
	}
	return plain
}

func (e *Expansion) Missing() []string {
	return slices.Clone(e.substitution.missing)
}

func (e *Expansion) Err() error {
	return e.substitution.failure()
}

func ExpandTexts(texts []string, variables string) ([]string, error) {
	expansion, err := NewExpansion(variables)
	if err != nil {
		return nil, err
	}
	filled := make([]string, len(texts))
	for i, text := range texts {
		filled[i] = expansion.Text(text)
	}
	if err := expansion.Err(); err != nil {
		return nil, err
	}
	return filled, nil
}

func FillVariables(values map[string]string) map[string]string {
	substitution := substitutionOf(values)
	substitution.generates = false
	filled := make(map[string]string, len(values))
	for name, value := range values {
		substitution.expansions = 0
		if expanded, ok := substitution.nested(name, value); ok {
			value = expanded
		}
		filled[name] = value
	}
	return filled
}

func PlaceholderSpans(text string) [][]int {
	return placeholderRe.FindAllStringIndex(text, -1)
}

func VariableName(inner string) string {
	return fallback.Variable(UnencodedName(inner))
}

func FallbackTexts(text string) []string {
	var found []string
	for _, span := range PlaceholderSpans(text) {
		if value := fallback.Value(UnencodedName(nameOf(text[span[0]:span[1]]))); value != "" {
			found = append(found, value)
		}
	}
	return found
}

func PromptName(name string) (string, bool) {
	if strings.HasPrefix(name, promptPrefix) && len(name) > len(promptPrefix) {
		return strings.TrimSpace(name[len(promptPrefix):]), true
	}
	return "", false
}

func IsDynamicVariable(name string) bool {
	_, known, err := dynamicValue(name)
	return known && err == nil
}

func dynamicValue(name string) (string, bool, error) {
	if invocation, isCall := dynamic.ParseCall(name); isCall {
		generate, known := dynamic.Called(builtIns.canonical(invocation.Name))
		if !known {
			return "", false, nil
		}
		value, err := generate(invocation.Argument)
		return value, true, err
	}
	if generate, known := dynamic.Generator(builtIns.canonical(name)); known {
		return generate(), true, nil
	}
	return "", false, nil
}
