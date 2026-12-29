package fallback

import "strings"

const (
	Separator     = ":-"
	dynamicPrefix = "$"
	promptPrefix  = "?"
	nestedOpen    = "{{"
)

func Split(inner string) (variable, value string, found bool) {
	inner = strings.TrimSpace(inner)
	if strings.HasPrefix(inner, dynamicPrefix) || strings.HasPrefix(inner, promptPrefix) {
		return "", "", false
	}
	head, tail, cut := strings.Cut(inner, Separator)
	variable = strings.TrimSpace(head)
	if !cut || variable == "" || strings.Contains(tail, nestedOpen) {
		return "", "", false
	}
	return variable, strings.TrimSpace(tail), true
}

func Variable(inner string) string {
	if variable, _, found := Split(inner); found {
		return variable
	}
	return inner
}

func Value(inner string) string {
	_, value, _ := Split(inner)
	return value
}

func Has(inner string) bool {
	_, _, found := Split(inner)
	return found
}
