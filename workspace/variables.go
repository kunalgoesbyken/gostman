package workspace

import (
	"bytes"
	"errors"
	"strings"

	"gopkg.in/yaml.v3"
)

const (
	DotEnvName       = ".env"
	variablesKey     = "variables"
	variablesMetaKey = "variablesMeta"
	exportPrefix     = "export "
	maxDotEnvBytes   = 1 << 20
)

func (w *Workspace) readManifest() (*yaml.Node, error) {
	content, err := w.disk.read(ManifestName)
	if err != nil {
		return nil, err
	}
	return parseDocument(content)
}

func (w *Workspace) Variables() string {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.manifestObject(variablesKey)
}

func (w *Workspace) VariablesMeta() string {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.manifestObject(variablesMetaKey)
}

func (w *Workspace) manifestObject(key string) string {
	root, err := w.readManifest()
	if err != nil {
		return emptyObject
	}
	return manifestObjectOf(root, key)
}

func manifestObjectOf(root *yaml.Node, key string) string {
	var failure error
	fields := readFields(root, []string{key}, &failure)
	if !fields.has(key) {
		return emptyObject
	}
	text := fields.jsonText(key, true, unchanged)
	if failure != nil || text == "" {
		return emptyObject
	}
	return text
}

func withoutKey(mapping *yaml.Node, key string) {
	kept := mapping.Content[:0]
	for i := 0; i+1 < len(mapping.Content); i += 2 {
		if mapping.Content[i].Value != key {
			kept = append(kept, mapping.Content[i], mapping.Content[i+1])
		}
	}
	mapping.Content = kept
}

func (w *Workspace) SaveVariables(text string) error {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.saveVariables(text, w.manifestObject(variablesMetaKey))
}

func (w *Workspace) SaveMarkedVariables(text, meta string) error {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.saveVariables(text, meta)
}

func (w *Workspace) saveVariables(text, meta string) error {
	plain, _, err := WithoutSecretVariables(text, meta)
	if err != nil {
		return err
	}
	plain, meta = placedNames(w.manifestObject(variablesKey), plain), placedNames(w.manifestObject(variablesMetaKey), meta)
	return w.updateManifest(func(_ nodeBuilder, root *yaml.Node) error {
		if err := setObject(root, variablesKey, plain); err != nil {
			return err
		}
		return setObject(root, variablesMetaKey, meta)
	})
}

func setObject(root *yaml.Node, key, text string) error {
	withoutKey(root, key)
	if strings.TrimSpace(text) == "" || strings.TrimSpace(text) == emptyObject {
		return nil
	}
	node := nodeBuilder{}.jsonText(text)
	if node == nil || !isContainer(node) {
		return errors.New("collection variables must be a JSON object")
	}
	setField(root, key, node)
	return nil
}

func (w *Workspace) DotEnv() map[string]string {
	content, err := w.disk.read(DotEnvName)
	if err != nil {
		return map[string]string{}
	}
	return ParseDotEnv(content)
}

func ParseDotEnv(content []byte) map[string]string {
	values := map[string]string{}
	if len(content) > maxDotEnvBytes {
		return values
	}
	text := strings.ReplaceAll(string(bytes.TrimPrefix(content, []byte("\xef\xbb\xbf"))), "\r\n", "\n")
	unclosed := map[byte]bool{}
	for offset := 0; offset < len(text); {
		start := offset
		offset = lineEndOf(text, start) + 1
		raw := text[start : offset-1]
		line := strings.TrimSpace(raw)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		line = strings.TrimPrefix(line, exportPrefix)
		name, value, found := strings.Cut(line, "=")
		name = strings.TrimSpace(name)
		if !found || name == "" {
			continue
		}
		value = strings.TrimSpace(value)
		if value != "" && (value[0] == '"' || value[0] == '\'') && !unclosed[value[0]] {
			opening := start + strings.LastIndex(raw, value)
			if quoted, end, closed := quotedDotEnvValue(text[opening:]); closed {
				values[name] = quoted
				offset = lineEndOf(text, opening+end) + 1
				continue
			}
			unclosed[value[0]] = true
		}
		values[name] = dotEnvValue(value)
	}
	return values
}

func lineEndOf(text string, from int) int {
	if newline := strings.IndexByte(text[from:], '\n'); newline >= 0 {
		return from + newline
	}
	return len(text)
}

var dotEnvEscapes = map[byte]byte{'n': '\n', 't': '\t', 'r': '\r', '"': '"', '\\': '\\'}

func quotedDotEnvValue(raw string) (string, int, bool) {
	quote := raw[0]
	var value strings.Builder
	for index := 1; index < len(raw); index++ {
		character := raw[index]
		switch {
		case character == quote:
			return value.String(), index + 1, true
		case character == '\\' && quote == '"' && index+1 < len(raw):
			index++
			if replacement, known := dotEnvEscapes[raw[index]]; known {
				value.WriteByte(replacement)
				continue
			}
			value.WriteByte(character)
			value.WriteByte(raw[index])
		default:
			value.WriteByte(character)
		}
	}
	return "", 0, false
}

func dotEnvValue(raw string) string {
	if raw != "" && (raw[0] == '"' || raw[0] == '\'') {
		if value, _, closed := quotedDotEnvValue(raw); closed {
			return value
		}
	}
	if comment := strings.Index(raw, " #"); comment >= 0 {
		raw = strings.TrimSpace(raw[:comment])
	}
	return raw
}
