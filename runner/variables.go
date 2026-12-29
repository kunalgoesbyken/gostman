package runner

import (
	"bytes"
	"encoding/json"
	"fmt"
	"maps"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/workspace"
)

type variables map[string]json.RawMessage

func parseVariables(text string) (variables, error) {
	parsed := variables{}
	if strings.TrimSpace(text) == "" {
		return parsed, nil
	}
	if err := json.Unmarshal([]byte(text), &parsed); err != nil || parsed == nil {
		return nil, fmt.Errorf("its variables are not a JSON object")
	}
	return parsed, nil
}

func parseLayer(text string) (variables, error) {
	parsed, err := parseVariables(text)
	if err != nil {
		return nil, err
	}
	return parsed.withValues(), nil
}

func (v variables) text() string {
	var encoded strings.Builder
	encoder := json.NewEncoder(&encoded)
	encoder.SetEscapeHTML(false)
	_ = encoder.Encode(v)
	return strings.TrimSuffix(encoded.String(), "\n")
}

func (v variables) merge(additions variables) {
	for name, value := range additions {
		v[name] = value
	}
}

func (v variables) override(overrides map[string]string) {
	for name, value := range overrides {
		encoded, _ := json.Marshal(value)
		v[name] = encoded
	}
}

func layered(scopes ...variables) variables {
	merged := variables{}
	for _, scope := range scopes {
		merged.merge(scope)
	}
	return merged
}

type variableFlags map[string]struct {
	Enabled *bool `json:"enabled"`
}

func ownVariables(e Environment) (variables, error) {
	parsed, err := parseLayer(e.Variables)
	if err != nil {
		return nil, fmt.Errorf("environment %q cannot be used: %w", e.Name, err)
	}
	var flags variableFlags
	if strings.TrimSpace(e.Meta) != "" {
		if err := json.Unmarshal([]byte(e.Meta), &flags); err != nil {
			return nil, fmt.Errorf("environment %q has unreadable variable settings: %w", e.Name, err)
		}
	}
	for name, flag := range flags {
		if flag.Enabled != nil && !*flag.Enabled {
			delete(parsed, name)
		}
	}
	return parsed, nil
}

func environmentScopes(environments []Environment, folders []Folder, environment Environment) ([]variables, error) {
	chain, err := environmentChain(environments, folders, environment)
	if err != nil {
		return nil, err
	}
	scopes := make([]variables, 0, len(chain))
	for _, link := range chain {
		scope, err := ownVariables(link)
		if err != nil {
			return nil, err
		}
		scopes = append(scopes, scope)
	}
	return scopes, nil
}

func findEnvironment(environments []Environment, id string) (Environment, bool) {
	for _, candidate := range environments {
		if id != "" && candidate.Id == id {
			return candidate, true
		}
	}
	return Environment{}, false
}

func startingSlot(environments []Environment, folders []Folder, environment Environment, overrides, resolved map[string]string) (*environmentSlot, error) {
	scopes, err := environmentScopes(environments, folders, environment)
	if err != nil {
		return nil, err
	}
	last := len(scopes) - 1
	slot := &environmentSlot{name: environment.Name, inherited: layered(scopes[:last]...), own: scopes[last]}
	slot.own.override(overrides)
	for name, value := range resolved {
		target := slot.own
		if _, isOwn := slot.own[name]; !isOwn && slot.inherited[name] != nil {
			target = slot.inherited
		}
		target.override(map[string]string{name: value})
	}
	return slot, nil
}

const textVariableType = "string"

type variableRow struct {
	Key     string          `json:"key"`
	Value   json.RawMessage `json:"value"`
	Type    string          `json:"type"`
	Enabled *bool           `json:"enabled"`
}

func (r variableRow) encoded() json.RawMessage {
	if len(r.Value) == 0 {
		return json.RawMessage("null")
	}
	return r.Value
}

func (r variableRow) isTyped() bool {
	return r.Type != "" && r.Type != textVariableType
}

func sentRows(text string) []variableRow {
	var rows []variableRow
	if json.Unmarshal([]byte(text), &rows) != nil {
		return nil
	}
	return slices.DeleteFunc(rows, func(row variableRow) bool {
		return strings.TrimSpace(row.Key) == "" || (row.Enabled != nil && !*row.Enabled)
	})
}

func (r Request) hasVariables() bool {
	return len(sentRows(r.Vars)) > 0
}

func (r Request) hasTypedVariables() bool {
	return slices.ContainsFunc(sentRows(r.Vars), variableRow.isTyped)
}

func (r Request) OwnVariables() map[string]string {
	return requestScope(r.Vars).plain()
}

type orderedScope struct {
	values variables
	order  []string
}

func newOrderedScope() orderedScope {
	return orderedScope{values: variables{}}
}

func (o *orderedScope) add(name string, value json.RawMessage) {
	if _, held := o.values[name]; !held {
		o.order = append(o.order, name)
	}
	o.values[name] = value
}

func orderedRequestScope(text string) orderedScope {
	scope := newOrderedScope()
	for _, row := range sentRows(text) {
		scope.add(row.Key, row.encoded())
	}
	return scope
}

func requestScope(text string) variables {
	return orderedRequestScope(text).values
}

func objectNames(text string) []string {
	decoder := json.NewDecoder(strings.NewReader(text))
	if opening, err := decoder.Token(); err != nil || opening != json.Delim('{') {
		return nil
	}
	var names []string
	for decoder.More() {
		token, err := decoder.Token()
		name, isName := token.(string)
		if err != nil || !isName {
			break
		}
		names = append(names, name)
		var skipped json.RawMessage
		if decoder.Decode(&skipped) != nil {
			break
		}
	}
	return names
}

func (v variables) inOrder(order []string) json.RawMessage {
	var encoded bytes.Buffer
	written := map[string]bool{}
	encoded.WriteByte('{')
	write := func(name string) {
		if len(written) > 0 {
			encoded.WriteByte(',')
		}
		written[name] = true
		key, _ := json.Marshal(name)
		encoded.Write(key)
		encoded.WriteByte(':')
		if value := v[name]; len(value) > 0 {
			encoded.Write(value)
		} else {
			encoded.WriteString("null")
		}
	}
	for _, name := range order {
		if _, held := v[name]; held && !written[name] {
			write(name)
		}
	}
	for _, name := range slices.Sorted(maps.Keys(v)) {
		if !written[name] {
			write(name)
		}
	}
	encoded.WriteByte('}')
	return encoded.Bytes()
}

const scopeSession = "session"

type scopedWrites map[string]variables

func isNull(value json.RawMessage) bool {
	return bytes.Equal(bytes.TrimSpace(value), []byte("null"))
}

func (v variables) change(changes variables) {
	for name, value := range changes {
		if isNull(value) {
			delete(v, name)
			continue
		}
		v[name] = value
	}
}

func (v variables) withValues() variables {
	kept := variables{}
	for name, value := range v {
		if !isNull(value) {
			kept[name] = value
		}
	}
	return kept
}

func (v variables) forget(changes variables) {
	for name := range changes {
		delete(v, name)
	}
}

func baseScopes(stored Collection) (variables, variables, variables, error) {
	collection, err := ownVariables(Environment{Variables: stored.Variables, Meta: stored.VariablesMeta})
	if err != nil {
		return nil, nil, nil, fmt.Errorf("the collection variables are not a JSON object")
	}
	globals, err := globalScope(stored.Globals)
	if err != nil {
		return nil, nil, nil, err
	}
	processed := variables{}
	for name, value := range stored.DotEnv {
		encoded, _ := json.Marshal(value)
		processed[workspace.ProcessEnvironmentPrefix+name] = encoded
	}
	return processed, globals, collection, nil
}

func globalScope(globals []Environment) (variables, error) {
	if len(globals) == 0 {
		return variables{}, nil
	}
	scopes, err := environmentScopes(globals, nil, globals[0])
	if err != nil {
		return nil, err
	}
	return layered(scopes...), nil
}

func (c Collection) ResolvedVariables(environment Environment) (string, error) {
	scopes, err := environmentScopes(c.Environments, c.Folders, environment)
	if err != nil {
		return "", err
	}
	return layered(scopes...).text(), nil
}
