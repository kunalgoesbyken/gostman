package scan

import (
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/redact"
)

func writtenFallbacks(kind rule, text string) []match {
	var found []match
	for _, written := range engine.FallbackTexts(text) {
		if !isPlaceholder(written) {
			found = append(found, match{kind, written})
		}
	}
	return found
}

func named(name string) judge {
	if redact.IsSensitiveName(name) {
		return randomValues
	}
	return nil
}

func namedHeader(name string) judge {
	if redact.IsSecretHeader(name, false) {
		return randomValues
	}
	return nil
}

func randomValues(value string) []match {
	if hasReference(value) {
		value = strings.Join(engine.FallbackTexts(value), " ")
	}
	var found []match
	for _, piece := range pieces(value) {
		if !isPlaceholder(piece) && looksRandom(piece) {
			found = append(found, match{entropyRule, piece})
		}
	}
	return found
}

func literal(kind rule) judge {
	return func(value string) []match {
		trimmed := strings.TrimSpace(value)
		if hasReference(trimmed) {
			return writtenFallbacks(kind, trimmed)
		}
		if isPlaceholder(trimmed) {
			return nil
		}
		return []match{{kind, trimmed}}
	}
}
