package engine

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"github.com/kunalgoesbyken/gostman/datafile"
	"github.com/kunalgoesbyken/gostman/engine/dynamic"
	"github.com/kunalgoesbyken/gostman/engine/fallback"
	"github.com/kunalgoesbyken/gostman/jsonvalue"
	"github.com/kunalgoesbyken/gostman/locales"
)

const (
	rowSecretKey    = "secret"
	placeholderOpen = "{{"
)

type pair struct {
	key   string
	value string
}

var placeholderRe = regexp.MustCompile(`{{([^}]+)}}`)

func hasPlaceholder(text string) bool {
	return strings.Contains(text, placeholderOpen) && placeholderRe.MatchString(text)
}

var errTrailingJSON = locales.Errorf(locales.EngineRequestTrailingJson, nil)

func decodeJSON(raw string) (any, error) {
	dec := json.NewDecoder(strings.NewReader(raw))
	dec.UseNumber()
	var v any
	if err := dec.Decode(&v); err != nil {
		return nil, err
	}
	if _, err := dec.Token(); err != io.EOF {
		return nil, errTrailingJSON
	}
	return v, nil
}

func scalarString(v any) string {
	switch t := v.(type) {
	case nil:
		return ""
	case string:
		return t
	case json.Number:
		return t.String()
	case bool:
		return strconv.FormatBool(t)
	default:
		encoded, _ := json.Marshal(t)
		return string(encoded)
	}
}

func variableText(value any, raw json.RawMessage) string {
	switch value.(type) {
	case map[string]any, []any:
		var compact bytes.Buffer
		if json.Compact(&compact, raw) == nil {
			return compact.String()
		}
	}
	return scalarString(value)
}

func parseVariables(raw string) (map[string]string, error) {
	raw = strings.TrimPrefix(raw, datafile.ByteOrderMark)
	if strings.TrimSpace(raw) == "" {
		return nil, nil
	}
	decoded, err := decodeJSON(raw)
	if err != nil {
		return nil, err
	}
	object, ok := decoded.(map[string]any)
	if !ok {
		return nil, locales.Errorf(locales.EngineRequestExpectedObject, nil)
	}
	var raws map[string]json.RawMessage
	_ = json.Unmarshal([]byte(raw), &raws)
	variables := make(map[string]string, len(object))
	for key, value := range object {
		if value != nil {
			variables[key] = variableText(value, raws[key])
		}
	}
	return variables, nil
}

var maxEncodedBody = builtIns.limits.EncodedBytes

var (
	errOverworked      = locales.Errorf(locales.EngineRequestVariablesTooDeep, locales.Params{"example": "{{...}}"})
	errEncoderArgument = errors.New("write the name of a variable between the parentheses, as in {{$base64(invoice)}}")
)

type substitution struct {
	variables  map[string]string
	budget     int
	exceeded   bool
	files      FileReader
	read       map[string]string
	fileBytes  int
	err        error
	filling    []string
	encoding   int
	expansions int
	total      int
	overworked bool
	generated  map[slot]string
	generates  bool
	missing    []string
}

func newSubstitution(variables string) (*substitution, error) {
	parsed, err := parseVariables(variables)
	if err != nil {
		return nil, locales.Wrap(locales.EngineRequestVariablesInvalid, nil, err)
	}
	return substitutionOf(parsed), nil
}

func substitutionOf(variables map[string]string) *substitution {
	return &substitution{variables: variables, budget: maxEncodedBody, generates: true, generated: map[slot]string{}}
}

func (s *substitution) readingFiles(files FileReader) {
	s.files = files
	s.read = map[string]string{}
}

func (s *substitution) failure() error {
	if s.err != nil {
		return s.err
	}
	if s.exceeded {
		return locales.Errorf(locales.EngineRequestTooLargeExpanded, locales.Params{"size": maxRequestBody >> 20})
	}
	if s.overworked {
		return errOverworked
	}
	return nil
}

func (s *substitution) variable(name string) (string, string, bool) {
	if value, ok := s.variables[name]; ok {
		return name, value, true
	}
	if asked, isPrompt := PromptName(name); isPrompt {
		for _, key := range []string{promptPrefix + asked, asked} {
			if value, ok := s.variables[key]; ok {
				return key, value, true
			}
		}
	}
	return "", "", false
}

func (s *substitution) resolve(name string) (string, bool) {
	key, value, ok := s.variable(name)
	if !ok {
		return "", false
	}
	return s.nested(key, value)
}

func (s *substitution) nested(name, value string) (string, bool) {
	if !hasPlaceholder(value) {
		return value, true
	}
	if slices.Contains(s.filling, name) || len(s.filling) >= builtIns.limits.Nesting || !s.spend() {
		return "", false
	}
	s.filling = append(s.filling, name)
	defer func() { s.filling = s.filling[:len(s.filling)-1] }()
	return s.fill(value, false, maxEncodedBody, name)
}

func (s *substitution) spend() bool {
	s.overworked = s.overworked || s.total >= builtIns.limits.RequestExpansions
	if s.exceeded || s.overworked || s.expansions >= builtIns.limits.Expansions {
		return false
	}
	s.expansions++
	s.total++
	return true
}

type slot struct {
	owner string
	index int
}

func IsVariableName(name string) bool {
	placeholder := "{{" + name + "}}"
	return name == strings.TrimSpace(name) && placeholderRe.FindString(placeholder) == placeholder
}

func nameOf(match string) string {
	return strings.TrimSpace(match[2 : len(match)-2])
}

func (s *substitution) lookup(match string, readsFiles bool, at slot) (string, bool) {
	return s.value(nameOf(match), readsFiles, at)
}

func (s *substitution) value(name string, readsFiles bool, at slot) (string, bool) {
	if value, ok := s.resolve(name); ok {
		return value, true
	}
	if variable, text, found := fallback.Split(name); found {
		return s.orFallback(variable, text)
	}
	if invocation, isCall := dynamic.ParseCall(name); isCall {
		if encode, isEncoder := encoders[invocation.Name]; isEncoder {
			return s.encoded(encode, name, strings.TrimSpace(invocation.Argument), readsFiles, at)
		}
		if reference, isFile := fileReferenceOf(invocation); isFile {
			if !readsFiles {
				return "", false
			}
			return s.file(name, reference)
		}
	}
	if !s.generates {
		return "", false
	}
	return s.generate(name, at)
}

func (s *substitution) orFallback(variable, text string) (string, bool) {
	if _, _, defined := s.variable(variable); defined {
		return s.resolve(variable)
	}
	return text, true
}

func (s *substitution) encoded(encode func(string) string, name, argument string, readsFiles bool, at slot) (string, bool) {
	if argument == "" {
		s.refuse(locales.Wrap(locales.EngineVariablesCannotFill, locales.Params{"name": placeholderOf(name)}, errEncoderArgument))
		return "", false
	}
	if s.encoding >= builtIns.limits.Nesting || s.exceeded {
		return "", false
	}
	s.encoding++
	defer func() { s.encoding-- }()
	value, ok := s.value(argument, readsFiles, at)
	if !ok {
		s.noteMissing(argument)
		return "", false
	}
	encoded := encode(value)
	if len(encoded) > maxEncodedBody {
		s.exceeded = true
		return "", false
	}
	return encoded, true
}

func (s *substitution) generate(name string, at slot) (string, bool) {
	if value, ok := s.generated[at]; ok {
		return value, true
	}
	value, known, err := dynamicValue(name)
	if err != nil {
		s.refuse(locales.Wrap(locales.EngineVariablesCannotFill, locales.Params{"name": placeholderOf(name)}, err))
		return "", false
	}
	if known && at.owner != "" {
		s.generated[at] = value
	}
	return value, known
}

func (s *substitution) refuse(err error) {
	if s.err == nil {
		s.err = err
	}
}

func (s *substitution) file(name string, reference fileReference) (string, bool) {
	if s.files == nil {
		return "", false
	}
	text, ok := s.read[name]
	if !ok {
		if text, ok = s.load(name, reference); !ok {
			return "", false
		}
	}
	if reference.mode != readTemplate {
		return text, true
	}
	return s.nested(name, text)
}

func (s *substitution) load(name string, reference fileReference) (string, bool) {
	if s.exceeded || s.err != nil {
		return "", false
	}
	data, err := s.files(reference.path)
	if err != nil {
		s.err = err
		return "", false
	}
	s.fileBytes += len(data)
	if s.fileBytes > maxRequestBody {
		s.exceeded = true
		return "", false
	}
	text := reference.encode(data)
	s.read[name] = text
	return text, true
}

func (s *substitution) fill(input string, readsFiles bool, limit int, owner string) (string, bool) {
	var filled strings.Builder
	last := 0
	for index, span := range placeholderRe.FindAllStringIndex(input, -1) {
		match := input[span[0]:span[1]]
		value, ok := s.lookup(match, readsFiles, slot{owner: owner, index: index})
		if !ok {
			s.noteMissing(nameOf(match))
			value = match
		}
		filled.WriteString(input[last:span[0]])
		filled.WriteString(value)
		last = span[1]
		if filled.Len() > limit {
			s.exceeded = true
			return "", false
		}
	}
	filled.WriteString(input[last:])
	if filled.Len() > limit {
		s.exceeded = true
		return "", false
	}
	return filled.String(), true
}

func (s *substitution) noteMissing(name string) {
	if s.isUndefined(name) && !slices.Contains(s.missing, name) {
		s.missing = append(s.missing, name)
	}
}

func (s *substitution) isUndefined(name string) bool {
	if name == "" || strings.HasPrefix(name, dynamicPrefix) || fallback.Has(name) {
		return false
	}
	if _, isPrompt := PromptName(name); isPrompt {
		return false
	}
	_, _, defined := s.variable(name)
	return !defined
}

func (s *substitution) apply(input string) string {
	if s.exceeded {
		return input
	}
	s.expansions = 0
	filled, ok := s.fill(input, true, s.budget, "")
	if !ok {
		return input
	}
	s.budget -= len(filled)
	return filled
}

type pairRow struct {
	pair
	enabled bool
	plain   bool
}

func parseRows(raw string) ([]pairRow, error) {
	if strings.TrimSpace(raw) == "" {
		return nil, nil
	}
	decoded, err := decodeJSON(raw)
	if err != nil {
		return nil, err
	}
	switch value := decoded.(type) {
	case map[string]any:
		return rowsFromPairs(pairsFromObject(value)), nil
	case []any:
		return rowsFromList(value), nil
	default:
		return nil, locales.Errorf(locales.EngineRequestExpectedRows, nil)
	}
}

func parsePairs(raw string) ([]pair, error) {
	rows, err := parseRows(raw)
	if err != nil {
		return nil, err
	}
	return enabledPairs(rows), nil
}

func rowsFromPairs(pairs []pair) []pairRow {
	rows := make([]pairRow, len(pairs))
	for i, entry := range pairs {
		rows[i] = pairRow{pair: entry, enabled: true}
	}
	return rows
}

func enabledRows(rows []pairRow) []pairRow {
	var enabled []pairRow
	for _, entry := range rows {
		if entry.enabled {
			enabled = append(enabled, entry)
		}
	}
	return enabled
}

func enabledPairs(rows []pairRow) []pair {
	var pairs []pair
	for _, entry := range enabledRows(rows) {
		pairs = append(pairs, entry.pair)
	}
	return pairs
}

func pairsFromObject(object map[string]any) []pair {
	keys := jsonvalue.SortedKeys(object)

	var pairs []pair
	for _, key := range keys {
		if values, ok := object[key].([]any); ok {
			for _, value := range values {
				pairs = append(pairs, pair{key, scalarString(value)})
			}
			continue
		}
		pairs = append(pairs, pair{key, scalarString(object[key])})
	}
	return pairs
}

func rowsFromList(items []any) []pairRow {
	var rows []pairRow
	for _, item := range items {
		fields, ok := item.(map[string]any)
		if !ok {
			continue
		}
		key := scalarString(fields["key"])
		if strings.TrimSpace(key) == "" {
			continue
		}
		rows = append(rows, pairRow{pair: pair{key, scalarString(fields["value"])}, enabled: fields["enabled"] != false, plain: fields[rowSecretKey] == false})
	}
	return rows
}

func substitutePairs(pairs []pair, substitute func(string) string) []pair {
	out := make([]pair, len(pairs))
	for i, p := range pairs {
		out[i] = pair{substitute(p.key), substitute(p.value)}
	}
	return out
}
