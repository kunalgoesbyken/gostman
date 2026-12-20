package lint

import (
	"strings"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
)

func blank(v any) bool {
	return strings.TrimSpace(jsonvalue.AsString(v)) == ""
}

func escapeToken(token string) string {
	return strings.ReplaceAll(strings.ReplaceAll(token, "~", "~0"), "/", "~1")
}

func pointer(tokens ...string) string {
	var out strings.Builder
	for _, token := range tokens {
		out.WriteByte('/')
		out.WriteString(escapeToken(token))
	}
	return out.String()
}
