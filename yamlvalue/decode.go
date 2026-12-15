package yamlvalue

import "gopkg.in/yaml.v3"

func Decode(data []byte) (any, error) {
	var document yaml.Node
	if err := yaml.Unmarshal(data, &document); err != nil {
		return nil, err
	}
	var value any
	if len(document.Content) == 0 {
		return value, nil
	}
	if !hasAlias(document.Content[0]) {
		if converted, ok := convert(document.Content[0]); ok {
			return converted, nil
		}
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
	case node.Kind == yaml.MappingNode && node.ShortTag() == "!!map" && stringKeys(node):
		return convertMapping(node)
	case node.Kind == yaml.SequenceNode && node.ShortTag() == "!!seq":
		return convertSequence(node)
	}
	var value any
	if err := node.Decode(&value); err != nil {
		return nil, false
	}
	return value, true
}

func stringKeys(node *yaml.Node) bool {
	for index := 0; index < len(node.Content); index += 2 {
		key := node.Content[index]
		if key.Kind != yaml.ScalarNode || key.ShortTag() != "!!str" {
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
