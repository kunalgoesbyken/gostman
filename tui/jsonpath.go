package tui

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
)

var errNotJSON = errors.New("not JSON")

type stepKind int

const (
	stepKey stepKind = iota
	stepIndex
	stepEach
)

type pathStep struct {
	kind  stepKind
	key   string
	index int
	at    int
}

type jsonPath struct {
	source string
	steps  []pathStep
}

type member struct {
	key   string
	value json.RawMessage
}

func queryJSON(body, source string) (string, error) {
	if !json.Valid([]byte(body)) {
		return "", errNotJSON
	}
	path, err := parsePath(source)
	if err != nil {
		return "", err
	}
	results, err := path.eval(json.RawMessage(body))
	if err != nil {
		return "", err
	}
	if path.iterates() {
		return "[" + joinRaw(results) + "]", nil
	}
	return string(bytes.TrimSpace(results[0])), nil
}

func joinRaw(values []json.RawMessage) string {
	texts := make([]string, len(values))
	for i, value := range values {
		texts[i] = string(bytes.TrimSpace(value))
	}
	return strings.Join(texts, ",")
}

func parsePath(source string) (jsonPath, error) {
	text := strings.TrimSpace(source)
	path := jsonPath{source: text}
	if text == "." {
		return path, nil
	}
	for pos := 0; pos < len(text); {
		step, next, err := parseStep(text, pos)
		if err != nil {
			return jsonPath{}, err
		}
		path.steps = append(path.steps, step)
		pos = next
	}
	return path, nil
}

func parseStep(text string, pos int) (pathStep, int, error) {
	switch text[pos] {
	case '[':
		return parseBracket(text, pos, pos)
	case '.':
		if pos+1 < len(text) && text[pos+1] == '[' {
			return parseBracket(text, pos+1, pos)
		}
		return parseName(text, pos)
	}
	return pathStep{}, 0, fmt.Errorf("expected . or [ at position %d", pos)
}

func parseName(text string, dot int) (pathStep, int, error) {
	start := dot + 1
	end := start
	for end < len(text) && text[end] != '.' && text[end] != '[' {
		end++
	}
	if end == start {
		return pathStep{}, 0, fmt.Errorf("empty key at position %d", start)
	}
	return pathStep{kind: stepKey, key: text[start:end], at: dot}, end, nil
}

func parseBracket(text string, open, at int) (pathStep, int, error) {
	inner := open + 1
	if inner >= len(text) {
		return pathStep{}, 0, fmt.Errorf("missing ] at position %d", inner)
	}
	if text[inner] == ']' {
		return pathStep{kind: stepEach, at: at}, inner + 1, nil
	}
	if text[inner] == '"' {
		return parseQuotedKey(text, inner, at)
	}
	end := strings.IndexByte(text[inner:], ']')
	if end < 0 {
		return pathStep{}, 0, fmt.Errorf("missing ] at position %d", len(text))
	}
	index, err := strconv.Atoi(text[inner : inner+end])
	if err != nil {
		return pathStep{}, 0, fmt.Errorf("bad index %q at position %d", text[inner:inner+end], inner)
	}
	return pathStep{kind: stepIndex, index: index, at: at}, inner + end + 1, nil
}

func parseQuotedKey(text string, quote, at int) (pathStep, int, error) {
	end := quote + 1
	for end < len(text) && text[end] != '"' {
		if text[end] == '\\' {
			end++
		}
		end++
	}
	if end >= len(text) {
		return pathStep{}, 0, fmt.Errorf("unterminated key at position %d", quote)
	}
	var key string
	if err := json.Unmarshal([]byte(text[quote:end+1]), &key); err != nil {
		return pathStep{}, 0, fmt.Errorf("bad key at position %d", quote)
	}
	if end+1 >= len(text) || text[end+1] != ']' {
		return pathStep{}, 0, fmt.Errorf("missing ] at position %d", end+1)
	}
	return pathStep{kind: stepKey, key: key, at: at}, end + 2, nil
}

func (p jsonPath) iterates() bool {
	for _, step := range p.steps {
		if step.kind == stepEach {
			return true
		}
	}
	return false
}

func (p jsonPath) eval(root json.RawMessage) ([]json.RawMessage, error) {
	current := []json.RawMessage{root}
	for _, step := range p.steps {
		var next []json.RawMessage
		for _, node := range current {
			found, err := step.apply(node)
			if err != nil {
				return nil, fmt.Errorf("%w at %s", err, p.before(step))
			}
			next = append(next, found...)
		}
		current = next
	}
	return current, nil
}

func (p jsonPath) before(step pathStep) string {
	if step.at == 0 {
		return "."
	}
	return p.source[:step.at]
}

func (s pathStep) apply(node json.RawMessage) ([]json.RawMessage, error) {
	switch s.kind {
	case stepKey:
		return s.lookup(node)
	case stepIndex:
		return s.element(node)
	}
	return children(node)
}

func (s pathStep) lookup(node json.RawMessage) ([]json.RawMessage, error) {
	if kindOf(node) != "object" {
		return nil, fmt.Errorf("cannot read key %s of %s", s.key, kindOf(node))
	}
	members, err := objectMembers(node)
	if err != nil {
		return nil, err
	}
	for i := len(members) - 1; i >= 0; i-- {
		if members[i].key == s.key {
			return []json.RawMessage{members[i].value}, nil
		}
	}
	return nil, fmt.Errorf("no key %s", s.key)
}

func (s pathStep) element(node json.RawMessage) ([]json.RawMessage, error) {
	if kindOf(node) != "array" {
		return nil, fmt.Errorf("cannot index %s", kindOf(node))
	}
	elements, err := arrayElements(node)
	if err != nil {
		return nil, err
	}
	index := s.index
	if index < 0 {
		index += len(elements)
	}
	if index < 0 || index >= len(elements) {
		return nil, fmt.Errorf("index %d out of range (length %d)", s.index, len(elements))
	}
	return []json.RawMessage{elements[index]}, nil
}

func children(node json.RawMessage) ([]json.RawMessage, error) {
	switch kindOf(node) {
	case "array":
		return arrayElements(node)
	case "object":
		members, err := objectMembers(node)
		values := make([]json.RawMessage, len(members))
		for i, entry := range members {
			values[i] = entry.value
		}
		return values, err
	}
	return nil, fmt.Errorf("cannot iterate %s", kindOf(node))
}

func kindOf(node json.RawMessage) string {
	trimmed := bytes.TrimSpace(node)
	if len(trimmed) == 0 {
		return "empty"
	}
	switch trimmed[0] {
	case '{':
		return "object"
	case '[':
		return "array"
	case '"':
		return "string"
	case 't', 'f':
		return "boolean"
	case 'n':
		return "null"
	}
	return "number"
}

func arrayElements(node json.RawMessage) ([]json.RawMessage, error) {
	var elements []json.RawMessage
	err := json.Unmarshal(node, &elements)
	return elements, err
}

func objectMembers(node json.RawMessage) ([]member, error) {
	decoder := json.NewDecoder(bytes.NewReader(node))
	if _, err := decoder.Token(); err != nil {
		return nil, err
	}
	var members []member
	for decoder.More() {
		name, err := decoder.Token()
		if err != nil {
			return nil, err
		}
		var value json.RawMessage
		if err := decoder.Decode(&value); err != nil {
			return nil, err
		}
		members = append(members, member{key: name.(string), value: value})
	}
	return members, nil
}
