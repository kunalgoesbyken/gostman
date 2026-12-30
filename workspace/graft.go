package workspace

import (
	"reflect"

	"go.yaml.in/yaml/v3"
)

func graftComments(previous, content []byte) []byte {
	if len(previous) == 0 {
		return content
	}
	var before, after yaml.Node
	if yaml.Unmarshal(previous, &before) != nil || yaml.Unmarshal(content, &after) != nil {
		return content
	}
	if len(before.Content) == 0 || len(after.Content) == 0 {
		return content
	}
	copyComments(&before, &after)
	copyComments(before.Content[0], after.Content[0])
	oldPairs := mappingPairs(before.Content[0])
	for key, value := range mappingPairs(after.Content[0]) {
		if old, found := oldPairs[key]; found {
			copyComments(old.key, value.key)
			copyComments(old.value, value.value)
		}
	}
	grafted, err := encodeDocument(&after)
	if err != nil || !sameData(grafted, content) {
		return content
	}
	return grafted
}

type pair struct{ key, value *yaml.Node }

func mappingPairs(node *yaml.Node) map[string]pair {
	pairs := map[string]pair{}
	if node.Kind != yaml.MappingNode {
		return pairs
	}
	for index := 0; index+1 < len(node.Content); index += 2 {
		pairs[node.Content[index].Value] = pair{key: node.Content[index], value: node.Content[index+1]}
	}
	return pairs
}

func copyComments(from, to *yaml.Node) {
	to.HeadComment, to.LineComment, to.FootComment = from.HeadComment, from.LineComment, from.FootComment
}

func sameData(left, right []byte) bool {
	var a, b any
	return yaml.Unmarshal(left, &a) == nil && yaml.Unmarshal(right, &b) == nil && reflect.DeepEqual(a, b)
}
