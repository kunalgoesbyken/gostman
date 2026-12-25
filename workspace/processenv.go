package workspace

import (
	"fmt"
	"slices"
	"strings"
	"unicode"
)

const (
	ProcessEnvironmentPrefix = "process.env."

	MaxProcessNames      = 256
	MaxProcessValueBytes = 64 << 10
	maxProcessNameLength = 256
)

func CleanProcessNames(names []string) ([]string, error) {
	cleaned := make([]string, 0, len(names))
	for _, name := range names {
		name = strings.TrimSpace(name)
		if name == "" || slices.Contains(cleaned, name) {
			continue
		}
		if len(name) > maxProcessNameLength || strings.ContainsFunc(name, isUnusableNameRune) {
			return nil, fmt.Errorf("%q cannot be the name of an environment variable", name)
		}
		cleaned = append(cleaned, name)
	}
	if len(cleaned) > MaxProcessNames {
		return nil, fmt.Errorf("at most %d environment variables can be allowed", MaxProcessNames)
	}
	return cleaned, nil
}

func isUnusableNameRune(r rune) bool {
	return r == '=' || r == '{' || r == '}' || unicode.IsSpace(r) || unicode.IsControl(r)
}

func ProcessValues(trusted bool, allowed []string, dotEnv map[string]string, lookup func(string) (string, bool)) map[string]string {
	values := map[string]string{}
	if !trusted {
		return values
	}
	for _, name := range allowed {
		if _, defined := dotEnv[name]; defined {
			continue
		}
		value, found := lookup(name)
		if found && len(value) <= MaxProcessValueBytes {
			values[name] = value
		}
	}
	return values
}
