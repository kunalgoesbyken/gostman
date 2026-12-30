package report

import (
	"fmt"
	"slices"
	"strconv"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/runner"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	varFlag     = "--var "
	fromEnvFlag = "--var-from-env "
)

func quoted(name string) string {
	if strings.ContainsAny(name, " \t\"'") {
		return strconv.Quote(name + "=...")
	}
	return name + "=..."
}

func placeholders(names []string) string {
	wrapped := make([]string, len(names))
	for i, name := range names {
		wrapped[i] = "{{" + name + "}}"
	}
	return strings.Join(wrapped, ", ")
}

func flags(flag string, names []string, text func(string) string) string {
	parts := make([]string, len(names))
	for i, name := range names {
		parts[i] = flag + text(name)
	}
	return strings.Join(parts, " ")
}

func asIs(name string) string {
	return name
}

type group []string

func (g group) many() bool {
	return len(g) > 1
}

func (g group) object(alone bool) string {
	switch {
	case !alone:
		return placeholders(g)
	case g.many():
		return "them"
	}
	return "it"
}

func (g group) subject(alone bool) string {
	switch {
	case !alone:
		return placeholders(g)
	case g.many():
		return "They"
	}
	return "It"
}

func (g group) secret() string {
	if g.many() {
		return "are secrets, so their values are"
	}
	return "is a secret, so its value is"
}

func prefixed(names []string) []string {
	full := make([]string, len(names))
	for i, name := range names {
		full[i] = workspace.ProcessEnvironmentPrefix + name
	}
	return full
}

func Advice(names, secret []string) string {
	var open, held, process group
	for _, name := range names {
		switch {
		case strings.HasPrefix(name, workspace.ProcessEnvironmentPrefix):
			process = append(process, strings.TrimPrefix(name, workspace.ProcessEnvironmentPrefix))
		case slices.Contains(secret, name):
			held = append(held, name)
		default:
			open = append(open, name)
		}
	}
	alone := len(open) == len(names) || len(held) == len(names) || len(process) == len(names)
	var parts []string
	if len(open) > 0 {
		parts = append(parts, fmt.Sprintf("Define %s in an environment, or pass %s", open.object(alone), flags(varFlag, open, quoted)))
	}
	if len(held) > 0 {
		parts = append(parts, fmt.Sprintf("%s %s not saved in the workspace; pass %s with %s", held.subject(alone), held.secret(), held.object(alone), flags(fromEnvFlag, held, asIs)))
	}
	if len(process) > 0 {
		parts = append(parts, fmt.Sprintf("%s read%s an environment variable of this machine; allow %s with %s", group(prefixed(process)).subject(alone), verbEnding(process), process.object(alone), flags(fromEnvFlag, process, asIs)))
	}
	return engine.NotDefined(names) + ". " + strings.Join(parts, ". ")
}

func verbEnding(names group) string {
	if names.many() {
		return ""
	}
	return "s"
}

func context(result runner.Result) []string {
	var lines []string
	if result.Response != "" {
		lines = append(lines, Printable(responseLine(result)))
	}
	if len(result.Unresolved) > 0 {
		lines = append(lines, Printable(Advice(result.Unresolved, result.Secret)))
	}
	return lines
}
