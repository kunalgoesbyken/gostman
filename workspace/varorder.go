package workspace

import (
	"bytes"
	"encoding/json"
	"slices"
	"strings"
)

type namedValue struct {
	name  string
	value json.RawMessage
}

func orderedMembers(text string) ([]namedValue, bool) {
	decoder := json.NewDecoder(strings.NewReader(text))
	if token, err := decoder.Token(); err != nil || token != json.Delim('{') {
		return nil, false
	}
	var members []namedValue
	seen := map[string]bool{}
	for decoder.More() {
		token, err := decoder.Token()
		name, isName := token.(string)
		if err != nil || !isName || seen[name] {
			return nil, false
		}
		seen[name] = true
		var value json.RawMessage
		if decoder.Decode(&value) != nil {
			return nil, false
		}
		members = append(members, namedValue{name: name, value: value})
	}
	if token, err := decoder.Token(); err != nil || token != json.Delim('}') {
		return nil, false
	}
	return members, true
}

func compareNames(first, second string) int {
	if byLetters := strings.Compare(strings.ToLower(first), strings.ToLower(second)); byLetters != 0 {
		return byLetters
	}
	return strings.Compare(first, second)
}

func compareMembers(first, second namedValue) int {
	return compareNames(first.name, second.name)
}

func namesOf(members []namedValue) []string {
	names := make([]string, len(members))
	for index, member := range members {
		names[index] = member.name
	}
	return names
}

func encodedMembers(members []namedValue) (string, error) {
	var out bytes.Buffer
	out.WriteByte('{')
	for index, member := range members {
		if index > 0 {
			out.WriteByte(',')
		}
		name, err := json.Marshal(member.name)
		if err != nil {
			return "", err
		}
		out.Write(name)
		out.WriteByte(':')
		out.Write(member.value)
	}
	out.WriteByte('}')
	return out.String(), nil
}

func closestBefore(placed []namedValue, member namedValue) int {
	closest := -1
	for index, candidate := range placed {
		if compareMembers(candidate, member) < 0 && (closest < 0 || compareMembers(candidate, placed[closest]) > 0) {
			closest = index
		}
	}
	return closest
}

func placedNames(previous, next string) string {
	before, ok := orderedMembers(previous)
	if !ok {
		return next
	}
	after, ok := orderedMembers(next)
	if !ok {
		return next
	}
	known := map[string]bool{}
	for _, member := range before {
		known[member.name] = true
	}
	var kept, added []namedValue
	for _, member := range after {
		if !known[member.name] {
			added = append(added, member)
			continue
		}
		if len(added) > 0 {
			return next
		}
		kept = append(kept, member)
	}
	if len(added) == 0 || !slices.Equal(namesOf(kept), namesOf(withoutOthers(before, after))) {
		return next
	}
	for _, member := range added {
		at := closestBefore(kept, member) + 1
		kept = slices.Insert(kept, at, member)
	}
	placed, err := encodedMembers(kept)
	if err != nil {
		return next
	}
	return placed
}

func withoutOthers(members, wanted []namedValue) []namedValue {
	present := map[string]bool{}
	for _, member := range wanted {
		present[member.name] = true
	}
	return slices.DeleteFunc(slices.Clone(members), func(member namedValue) bool { return !present[member.name] })
}
