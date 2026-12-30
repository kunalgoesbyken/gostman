package secretstore

import (
	"bytes"
	"encoding/json"
	"net/url"

	"github.com/kunalgoesbyken/gostman/workspace"
)

func Key(scope, environmentId, name string) string {
	return url.PathEscape(scope) + "/" + url.PathEscape(environmentId) + "/" + url.PathEscape(name)
}

func writePairs(entries []workspace.VariableEntry) string {
	text := workspace.EncodeVariableEntries(entries)
	var indented bytes.Buffer
	if err := json.Indent(&indented, []byte(text), "", "  "); err != nil {
		return text
	}
	return indented.String()
}

func plainString(raw json.RawMessage) string {
	var text string
	if json.Unmarshal(raw, &text) == nil {
		return text
	}
	return string(raw)
}
