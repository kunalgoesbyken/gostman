package workspace

import (
	"bytes"
	"encoding/json"
	"reflect"

	"gopkg.in/yaml.v3"
)

var generatedJSON = map[string]bool{
	"Assertions": true, "CollectionVariables": true, "CollectionVariablesMeta": true, "Examples": true, "Extractors": true,
	"GrpcImportRoots": true, "GrpcProtos": true, "GrpcUploadedProtos": true, "Headers": true, "Meta": true,
	"QueryParams": true, "SocketMessages": true, "Variables": true,
}

func keepAuthored[T any](original, canonical *yaml.Node, read func(*yaml.Node) (T, error)) *yaml.Node {
	if original == nil || original.Kind != yaml.MappingNode || canonical == nil {
		return canonical
	}
	before, err := read(original)
	if err != nil {
		return canonical
	}
	wanted := mappingPairs(canonical)
	kept := make([]*yaml.Node, 0, len(original.Content))
	present := map[string]bool{}
	for index := 0; index+1 < len(original.Content); index += 2 {
		key, value := original.Content[index], original.Content[index+1]
		replacement, replaced := wanted[key.Value]
		if sameMeaning(original, index, replacement.value, replaced, before, read) && !dropsKeys(value, replacement.value) {
			kept = append(kept, key, value)
			present[key.Value] = true
			continue
		}
		if replaced {
			kept = append(kept, replacement.key, replacement.value)
			present[key.Value] = true
		}
	}
	composed := *original
	composed.Content = withNewKeys(kept, canonical, present)
	return &composed
}

func sameMeaning[T any](original *yaml.Node, index int, replacement *yaml.Node, replaced bool, before T, read func(*yaml.Node) (T, error)) bool {
	probe := *original
	if replaced {
		probe.Content = append([]*yaml.Node(nil), original.Content...)
		probe.Content[index+1] = replacement
	} else {
		probe.Content = append(append([]*yaml.Node(nil), original.Content[:index]...), original.Content[index+2:]...)
	}
	after, err := read(&probe)
	return err == nil && sameModel(before, after)
}

func dropsKeys(original, canonical *yaml.Node) bool {
	if canonical == nil || original.Kind != canonical.Kind {
		return false
	}
	switch original.Kind {
	case yaml.MappingNode:
		wanted := mappingPairs(canonical)
		for index := 0; index+1 < len(original.Content); index += 2 {
			pair, present := wanted[original.Content[index].Value]
			if !present || dropsKeys(original.Content[index+1], pair.value) {
				return true
			}
		}
	case yaml.SequenceNode:
		for index, item := range original.Content {
			if index < len(canonical.Content) && dropsKeys(item, canonical.Content[index]) {
				return true
			}
		}
	}
	return false
}

func withNewKeys(kept []*yaml.Node, canonical *yaml.Node, present map[string]bool) []*yaml.Node {
	position := map[string]int{}
	for index := 0; index+1 < len(kept); index += 2 {
		position[kept[index].Value] = index
	}
	after := 0
	for index := 0; index+1 < len(canonical.Content); index += 2 {
		key, value := canonical.Content[index], canonical.Content[index+1]
		if present[key.Value] {
			after = position[key.Value] + 2
			continue
		}
		kept = append(kept[:after], append([]*yaml.Node{key, value}, kept[after:]...)...)
		for name, at := range position {
			if at >= after {
				position[name] = at + 2
			}
		}
		position[key.Value] = after
		present[key.Value] = true
		after += 2
	}
	return kept
}

func strictModel[T any](first, second T) bool {
	return reflect.DeepEqual(first, second)
}

func sameModel[T any](first, second T) bool {
	return sameValue(reflect.ValueOf(&first).Elem(), reflect.ValueOf(&second).Elem(), false)
}

func sameJSONText(first, second string) bool {
	var compactFirst, compactSecond bytes.Buffer
	return json.Compact(&compactFirst, []byte(first)) == nil && json.Compact(&compactSecond, []byte(second)) == nil && bytes.Equal(compactFirst.Bytes(), compactSecond.Bytes())
}

func sameValue(first, second reflect.Value, generated bool) bool {
	if first.Kind() != second.Kind() {
		return false
	}
	switch first.Kind() {
	case reflect.String:
		return first.String() == second.String() || generated && sameJSONText(first.String(), second.String())
	case reflect.Struct:
		for index := range first.NumField() {
			if !sameValue(first.Field(index), second.Field(index), generatedJSON[first.Type().Field(index).Name]) {
				return false
			}
		}
		return true
	case reflect.Slice, reflect.Array:
		if first.Len() != second.Len() {
			return false
		}
		for index := range first.Len() {
			if !sameValue(first.Index(index), second.Index(index), generated) {
				return false
			}
		}
		return true
	case reflect.Map:
		if first.Len() != second.Len() {
			return false
		}
		for _, key := range first.MapKeys() {
			other := second.MapIndex(key)
			if !other.IsValid() || !sameValue(first.MapIndex(key), other, generated) {
				return false
			}
		}
		return true
	case reflect.Pointer, reflect.Interface:
		if first.IsNil() || second.IsNil() {
			return first.IsNil() == second.IsNil()
		}
		return sameValue(first.Elem(), second.Elem(), generated)
	case reflect.Bool:
		return first.Bool() == second.Bool()
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		return first.Int() == second.Int()
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		return first.Uint() == second.Uint()
	case reflect.Float32, reflect.Float64:
		return first.Float() == second.Float()
	}
	return first.CanInterface() && second.CanInterface() && reflect.DeepEqual(first.Interface(), second.Interface())
}
