package jsonvalue

import (
	"encoding/json"
	"maps"
	"slices"
)

func Embedded[T any](data []byte) T {
	var loaded T
	if err := json.Unmarshal(data, &loaded); err != nil {
		panic(err)
	}
	return loaded
}

func AsMap(v any) map[string]any {
	m, _ := v.(map[string]any)
	return m
}

func AsList(v any) []any {
	list, _ := v.([]any)
	return list
}

func AsString(v any) string {
	s, _ := v.(string)
	return s
}

func AsBool(v any) bool {
	b, _ := v.(bool)
	return b
}

func SortedKeys[V any](m map[string]V) []string {
	return slices.Sorted(maps.Keys(m))
}
