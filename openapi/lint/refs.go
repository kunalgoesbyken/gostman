package lint

import (
	"errors"
	"fmt"
	"strconv"
	"strings"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
)

const maxRefHops = 32

var errExternalRef = errors.New("external reference")

type refTarget struct {
	value any
	err   error
}

type refUse struct {
	Pointer string
	Ref     string
}

func refOf(v any) (string, bool) {
	ref, ok := jsonvalue.AsMap(v)["$ref"].(string)
	return ref, ok && ref != ""
}

func lookupLocal(root map[string]any, ref string) (any, error) {
	fragment, local := strings.CutPrefix(ref, "#")
	if !local {
		return nil, errExternalRef
	}
	found, err := jsonvalue.Walk(root, fragment)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", ref, err)
	}
	return found, nil
}

func followRef(root map[string]any, ref string) (any, error) {
	seen := map[string]bool{}
	for hop := 0; hop < maxRefHops; hop++ {
		if seen[ref] {
			return nil, fmt.Errorf("%s leads back to itself without reaching a definition", ref)
		}
		seen[ref] = true
		target, err := lookupLocal(root, ref)
		if err != nil {
			return nil, err
		}
		next, isRef := refOf(target)
		if !isRef {
			return target, nil
		}
		ref = next
	}
	return nil, fmt.Errorf("%s is part of a chain of more than %d $ref values", ref, maxRefHops)
}

func (s *Spec) follow(ref string) (any, error) {
	if cached, ok := s.targets[ref]; ok {
		return cached.value, cached.err
	}
	value, err := followRef(s.Root, ref)
	s.targets[ref] = refTarget{value: value, err: err}
	return value, err
}

func (s *Spec) resolve(v any) map[string]any {
	ref, isRef := refOf(v)
	if !isRef {
		return jsonvalue.AsMap(v)
	}
	target, err := s.follow(ref)
	if err != nil {
		return nil
	}
	return jsonvalue.AsMap(target)
}

func collectRefs(root map[string]any) []refUse {
	var uses []refUse
	collect(root, "", &uses)
	return uses
}

func collect(value any, at string, uses *[]refUse) {
	switch typed := value.(type) {
	case map[string]any:
		collectMap(typed, at, uses)
	case []any:
		for index, item := range typed {
			collect(item, at+"/"+strconv.Itoa(index), uses)
		}
	}
}

func collectMap(items map[string]any, at string, uses *[]refUse) {
	for _, key := range jsonvalue.SortedKeys(items) {
		if ref, isString := items[key].(string); isString && key == "$ref" {
			*uses = append(*uses, refUse{Pointer: at, Ref: ref})
			continue
		}
		collect(items[key], at+"/"+escapeToken(key), uses)
	}
}
