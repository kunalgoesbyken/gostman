package yamlvalue

import (
	"strconv"

	"gopkg.in/yaml.v3"
)

const (
	tagString = "!!str"
	tagNull   = "!!null"
	tagBool   = "!!bool"
	tagInt    = "!!int"

	longestPlainInt = 18
)

func Decode(data []byte) (any, error) {
	return decode(data, nil)
}

func DecodeEntries(data []byte, listed func(owner *yaml.Node, key string) bool) (any, error) {
	return decode(data, listed)
}

func decode(data []byte, listed func(owner *yaml.Node, key string) bool) (any, error) {
	var document yaml.Node
	if err := yaml.Unmarshal(data, &document); err != nil {
		return nil, err
	}
	if listed != nil {
		listEntries(&document, listed)
	}
	var value any
	if len(document.Content) == 0 {
		return value, nil
	}
	if converted, ok := convert(document.Content[0]); ok {
		return converted, nil
	}
	if err := document.Decode(&value); err != nil {
		return nil, err
	}
	return value, nil
}

func hasAlias(node *yaml.Node) bool {
	if node.Kind == yaml.AliasNode {
		return true
	}
	for _, child := range node.Content {
		if hasAlias(child) {
			return true
		}
	}
	return false
}

func convert(node *yaml.Node) (any, bool) {
	switch {
	case node.Kind == yaml.AliasNode:
		return nil, false
	case node.Kind == yaml.MappingNode && node.ShortTag() == "!!map" && stringKeys(node):
		return convertMapping(node)
	case node.Kind == yaml.SequenceNode && node.ShortTag() == "!!seq":
		return convertSequence(node)
	case node.Kind == yaml.ScalarNode:
		if value, ok := plainScalar(node); ok {
			return value, true
		}
	case hasAlias(node):
		return nil, false
	}
	var value any
	if err := node.Decode(&value); err != nil {
		return nil, false
	}
	return value, true
}

func plainScalar(node *yaml.Node) (any, bool) {
	tag := node.ShortTag()
	if tag == tagString {
		return node.Value, true
	}
	if node.Style != 0 {
		return nil, false
	}
	switch tag {
	case tagNull:
		return nil, isNull(node.Value)
	case tagBool:
		return plainBool(node.Value)
	case tagInt:
		return plainInt(node.Value)
	}
	return nil, false
}

func isNull(text string) bool {
	switch text {
	case "", "~", "null", "Null", "NULL":
		return true
	}
	return false
}

func plainBool(text string) (any, bool) {
	switch text {
	case "true", "True", "TRUE":
		return true, true
	case "false", "False", "FALSE":
		return false, true
	}
	return nil, false
}

func plainInt(text string) (any, bool) {
	digits := text
	if len(digits) > 0 && digits[0] == '-' {
		digits = digits[1:]
	}
	if len(digits) == 0 || len(digits) > longestPlainInt || (digits[0] == '0' && len(digits) > 1) || text == "-0" {
		return nil, false
	}
	for index := 0; index < len(digits); index++ {
		if digits[index] < '0' || digits[index] > '9' {
			return nil, false
		}
	}
	number, err := strconv.Atoi(text)
	return number, err == nil
}

func stringKeys(node *yaml.Node) bool {
	for index := 0; index < len(node.Content); index += 2 {
		key := node.Content[index]
		if key.Kind != yaml.ScalarNode || key.ShortTag() != tagString {
			return false
		}
	}
	return true
}

func convertMapping(node *yaml.Node) (any, bool) {
	result := make(map[string]any, len(node.Content)/2)
	for index := 0; index+1 < len(node.Content); index += 2 {
		key := node.Content[index].Value
		if _, duplicate := result[key]; duplicate {
			return nil, false
		}
		item, ok := convert(node.Content[index+1])
		if !ok {
			return nil, false
		}
		result[key] = item
	}
	return result, true
}

func convertSequence(node *yaml.Node) (any, bool) {
	result := make([]any, len(node.Content))
	for index, child := range node.Content {
		item, ok := convert(child)
		if !ok {
			return nil, false
		}
		result[index] = item
	}
	return result, true
}

func listEntries(node *yaml.Node, listed func(owner *yaml.Node, key string) bool) {
	for _, child := range node.Content {
		listEntries(child, listed)
	}
	if node.Kind != yaml.MappingNode {
		return
	}
	for index := 0; index+1 < len(node.Content); index += 2 {
		key, value := node.Content[index], node.Content[index+1]
		if value.Kind == yaml.MappingNode && key.Kind == yaml.ScalarNode && uniqueKeys(value) && listed(node, key.Value) {
			node.Content[index+1] = entriesOf(value)
		}
	}
}

func entriesOf(mapping *yaml.Node) *yaml.Node {
	entries := &yaml.Node{Kind: yaml.SequenceNode, Tag: "!!seq"}
	for index := 0; index+1 < len(mapping.Content); index += 2 {
		entries.Content = append(entries.Content, &yaml.Node{Kind: yaml.MappingNode, Tag: "!!map", Content: []*yaml.Node{
			{Kind: yaml.ScalarNode, Tag: tagString, Value: "key"}, mapping.Content[index],
			{Kind: yaml.ScalarNode, Tag: tagString, Value: "value"}, mapping.Content[index+1],
		}})
	}
	return entries
}

func uniqueKeys(mapping *yaml.Node) bool {
	seen := make(map[string]bool, len(mapping.Content)/2)
	for index := 0; index < len(mapping.Content); index += 2 {
		key := mapping.Content[index]
		if key.Kind == yaml.ScalarNode {
			if seen[key.Value] {
				return false
			}
			seen[key.Value] = true
		}
	}
	return true
}
