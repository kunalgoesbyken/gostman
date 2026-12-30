package workspace

import (
	"reflect"
	"strings"

	"go.yaml.in/yaml/v3"
)

var identityKeys = []string{"id", "name"}

func yamlFields(t reflect.Type) map[string]reflect.Type {
	fields := map[string]reflect.Type{}
	for index := range t.NumField() {
		name, _, _ := strings.Cut(t.Field(index).Tag.Get("yaml"), ",")
		if name != "" && name != "-" {
			fields[name] = t.Field(index).Type
		}
	}
	return fields
}

func graftUnknownKeys(old, fresh *yaml.Node, t reflect.Type) {
	if old == nil || fresh == nil {
		return
	}
	switch t.Kind() {
	case reflect.Pointer:
		graftUnknownKeys(old, fresh, t.Elem())
	case reflect.Slice:
		graftItems(old, fresh, t.Elem())
	case reflect.Struct:
		graftFields(old, fresh, t)
	}
}

func graftItems(old, fresh *yaml.Node, element reflect.Type) {
	if old.Kind != yaml.SequenceNode || fresh.Kind != yaml.SequenceNode {
		return
	}
	for index, item := range fresh.Content {
		graftUnknownKeys(counterpart(old.Content, item, index), item, element)
	}
}

func counterpart(candidates []*yaml.Node, item *yaml.Node, index int) *yaml.Node {
	if identity := identityOf(item); identity != "" {
		for _, candidate := range candidates {
			if identityOf(candidate) == identity {
				return candidate
			}
		}
		return nil
	}
	if index < len(candidates) {
		return candidates[index]
	}
	return nil
}

func identityOf(node *yaml.Node) string {
	pairs := mappingPairs(node)
	for _, key := range identityKeys {
		if found, ok := pairs[key]; ok && found.value.Value != "" {
			return key + ":" + found.value.Value
		}
	}
	return ""
}

func graftFields(old, fresh *yaml.Node, t reflect.Type) {
	if old.Kind != yaml.MappingNode || fresh.Kind != yaml.MappingNode {
		return
	}
	fields := yamlFields(t)
	oldPairs := mappingPairs(old)
	for index := 0; index+1 < len(fresh.Content); index += 2 {
		if previous, found := oldPairs[fresh.Content[index].Value]; found {
			graftUnknownKeys(previous.value, fresh.Content[index+1], fields[fresh.Content[index].Value])
		}
	}
	for index := 0; index+1 < len(old.Content); index += 2 {
		if _, known := fields[old.Content[index].Value]; !known {
			fresh.Content = append(fresh.Content, old.Content[index], old.Content[index+1])
		}
	}
}

func quoteStrings(node *yaml.Node) {
	if node.Kind == yaml.ScalarNode && node.ShortTag() == tagText {
		node.Style = yaml.DoubleQuotedStyle
	}
	for _, child := range node.Content {
		quoteStrings(child)
	}
}
