package openapi

import (
	"net/url"
	"sort"
	"strconv"
	"strings"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
)

const (
	styleForm   = "form"
	styleSpace  = "spaceDelimited"
	stylePipe   = "pipeDelimited"
	styleDeep   = "deepObject"
	rowText     = "text"
	arraySuffix = "[]"
)

var styleDelimiters = map[string]string{styleForm: ",", styleSpace: " ", stylePipe: "|"}

type formSpec struct {
	properties map[string]*SchemaNode
	encoding   map[string]map[string]any
}

type formPair struct {
	key   string
	value string
}

func (d *Document) mediaFormSpec(media map[string]any, doc *docCtx) formSpec {
	spec := formSpec{properties: map[string]*SchemaNode{}, encoding: map[string]map[string]any{}}
	if schema, ok := media["schema"]; ok {
		for _, property := range d.l.schemaTree(node{v: schema, d: doc}).Properties {
			spec.properties[property.Name] = property
		}
	}
	for name, entry := range jsonvalue.AsMap(media["encoding"]) {
		spec.encoding[name] = jsonvalue.AsMap(entry)
	}
	return spec
}

func (s formSpec) enabled(name string) bool {
	property, known := s.properties[name]
	return !known || property.Required
}

func members(item any) ([]string, map[string]any, bool) {
	switch typed := item.(type) {
	case *ordered:
		return typed.keys, typed.vals, true
	case map[string]any:
		return jsonvalue.SortedKeys(typed), typed, true
	}
	return nil, nil, false
}

func isStructured(item any) bool {
	if _, isList := item.([]any); isList {
		return true
	}
	_, _, isObject := members(item)
	return isObject
}

func (s formSpec) rows(value any, multipart bool) []Row {
	var rows []Row
	add := func(name string, pairs []formPair) {
		enabled := s.enabled(name)
		for _, pair := range pairs {
			row := Row{Key: pair.key, Value: pair.value, Enabled: enabled}
			if multipart {
				row.Type = rowText
			}
			rows = append(rows, row)
		}
	}
	if keys, values, isObject := members(value); isObject {
		for _, key := range keys {
			add(key, s.pairs(key, values[key], multipart))
		}
		return rows
	}
	if text, isText := value.(string); isText {
		if parsed, err := url.ParseQuery(text); err == nil {
			keys := make([]string, 0, len(parsed))
			for key := range parsed {
				keys = append(keys, key)
			}
			sort.Strings(keys)
			for _, key := range keys {
				add(key, []formPair{{key, parsed.Get(key)}})
			}
		}
	}
	return rows
}

func (s formSpec) pairs(name string, item any, multipart bool) []formPair {
	if !isStructured(item) {
		return []formPair{{name, scalarText(item)}}
	}
	entry := s.encoding[name]
	_, hasStyle := entry["style"]
	_, hasExplode := entry["explode"]
	if !hasStyle && !hasExplode {
		if _, hasType := entry["contentType"]; hasType || multipart {
			return typedPairs(name, item, hasType)
		}
	}
	style := jsonvalue.AsString(entry["style"])
	if style == "" {
		style = styleForm
	}
	explode := style == styleForm
	if given, ok := entry["explode"].(bool); ok {
		explode = given
	}
	return styledPairs(name, item, style, explode)
}

func typedPairs(name string, item any, explicit bool) []formPair {
	if list, isList := item.([]any); isList && !explicit && len(list) > 0 && !anyStructured(list) {
		return repeated(name, list)
	}
	return []formPair{{name, scalarText(item)}}
}

func anyStructured(list []any) bool {
	for _, item := range list {
		if isStructured(item) {
			return true
		}
	}
	return false
}

func repeated(name string, list []any) []formPair {
	pairs := make([]formPair, 0, len(list))
	for _, item := range list {
		pairs = append(pairs, formPair{name, scalarText(item)})
	}
	return pairs
}

func styledPairs(name string, item any, style string, explode bool) []formPair {
	if style == styleDeep {
		return deepPairs(name, item)
	}
	delimiter, known := styleDelimiters[style]
	if !known {
		delimiter = styleDelimiters[styleForm]
	}
	if list, isList := item.([]any); isList {
		if explode {
			if len(list) == 0 {
				return []formPair{{name, ""}}
			}
			return repeated(name, list)
		}
		texts := make([]string, 0, len(list))
		for _, entry := range list {
			texts = append(texts, scalarText(entry))
		}
		return []formPair{{name, strings.Join(texts, delimiter)}}
	}
	keys, values, _ := members(item)
	if len(keys) == 0 {
		return []formPair{{name, ""}}
	}
	if explode {
		pairs := make([]formPair, 0, len(keys))
		for _, key := range keys {
			pairs = append(pairs, formPair{key, scalarText(values[key])})
		}
		return pairs
	}
	parts := make([]string, 0, len(keys)*2)
	for _, key := range keys {
		parts = append(parts, key, scalarText(values[key]))
	}
	return []formPair{{name, strings.Join(parts, delimiter)}}
}

func deepPairs(prefix string, item any) []formPair {
	if list, isList := item.([]any); isList {
		if len(list) == 0 {
			return []formPair{{prefix + arraySuffix, ""}}
		}
		var pairs []formPair
		for index, entry := range list {
			if isStructured(entry) {
				pairs = append(pairs, deepPairs(prefix+"["+strconv.Itoa(index)+"]", entry)...)
			} else {
				pairs = append(pairs, formPair{prefix + arraySuffix, scalarText(entry)})
			}
		}
		return pairs
	}
	if keys, values, isObject := members(item); isObject {
		if len(keys) == 0 {
			return []formPair{{prefix, ""}}
		}
		var pairs []formPair
		for _, key := range keys {
			pairs = append(pairs, deepPairs(prefix+"["+key+"]", values[key])...)
		}
		return pairs
	}
	return []formPair{{prefix, scalarText(item)}}
}
