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
	root, err := w.readManifest()
	if err != nil {
		return err
	}
	plain, _, err := WithoutSecretVariables(text, meta)
	if err != nil {
		return err
	}
	if err := setObject(root, variablesKey, placedNames(w.manifestObject(variablesKey), plain)); err != nil {
		return err
	}
	if err := setObject(root, variablesMetaKey, placedNames(w.manifestObject(variablesMetaKey), meta)); err != nil {
		return err
	}
	content, err := encodeDocument(root)
	if err != nil {
		return err
	}
	return w.disk.write(ManifestName, content)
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
	content = bytes.TrimPrefix(content, []byte("\xef\xbb\xbf"))
	for _, raw := range strings.Split(string(content), "\n") {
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
		values[name] = dotEnvValue(strings.TrimSpace(value))
	}
	return values
}

var dotEnvEscapes = map[byte]byte{'n': '\n', 't': '\t', 'r': '\r', '"': '"', '\\': '\\'}

func quotedDotEnvValue(raw string) (string, bool) {
	quote := raw[0]
	var value strings.Builder
	for index := 1; index < len(raw); index++ {
		character := raw[index]
		switch {
		case character == quote:
			return value.String(), true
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
	return "", false
}

func dotEnvValue(raw string) string {
	if raw != "" && (raw[0] == '"' || raw[0] == '\'') {
		if value, closed := quotedDotEnvValue(raw); closed {
			return value
		}
	}
	if comment := strings.Index(raw, " #"); comment >= 0 {
		raw = strings.TrimSpace(raw[:comment])
	}
	return raw
}
