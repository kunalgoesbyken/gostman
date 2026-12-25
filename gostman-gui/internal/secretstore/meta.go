package secretstore

import (
	"bytes"
	"encoding/json"
	"net/url"
)

func Key(scope, environmentId, name string) string {
	return url.PathEscape(scope) + "/" + url.PathEscape(environmentId) + "/" + url.PathEscape(name)
}

type secretFlags map[string]struct {
	Secret  bool  `json:"secret,omitempty"`
	Enabled *bool `json:"enabled,omitempty"`
}

func parseMeta(text string) secretFlags {
	flags := secretFlags{}
	if text == "" {
		return flags
	}
	if err := json.Unmarshal([]byte(text), &flags); err != nil {
		return secretFlags{}
	}
	return flags
}

type orderedPair struct {
	name  string
	value json.RawMessage
}

func readPairs(text string) ([]orderedPair, bool) {
	decoder := json.NewDecoder(bytes.NewReader([]byte(text)))
	if token, err := decoder.Token(); err != nil || token != json.Delim('{') {
		return nil, false
	}
	var pairs []orderedPair
	for decoder.More() {
		token, err := decoder.Token()
		if err != nil {
			return nil, false
		}
		name, isName := token.(string)
		var value json.RawMessage
		if !isName || decoder.Decode(&value) != nil {
			return nil, false
		}
		pairs = append(pairs, orderedPair{name, value})
	}
	return pairs, true
}

func writePairs(pairs []orderedPair) string {
	var out bytes.Buffer
	out.WriteByte('{')
	for i, pair := range pairs {
		if i > 0 {
			out.WriteByte(',')
		}
		name, _ := json.Marshal(pair.name)
		out.Write(name)
		out.WriteByte(':')
		out.Write(pair.value)
	}
	out.WriteByte('}')
	var indented bytes.Buffer
	if err := json.Indent(&indented, out.Bytes(), "", "  "); err != nil {
		return out.String()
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
