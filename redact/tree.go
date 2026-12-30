package redact

import (
	"maps"
	"slices"
)

type Trail struct {
	hinted bool
	owner  string
}

func MapSensitive(node any, replace func(name, value string) string) bool {
	return walk(node, Trail{}, replace)
}

func MapSensitiveNames(node any, replace func(name, value string) string) bool {
	return walk(node, Trail{hinted: true}, replace)
}

func hasSecretMember(members map[string]any) bool {
	for name := range members {
		if isSecretName(name) {
			return true
		}
	}
	return false
}

func isSecretMember(name, value string, hinted bool) bool {
	if !IsSensitiveName(name) {
		return false
	}
	return hinted || !isAmbiguousName(name) || LooksLikeCredential(value)
}

func isFirmContainer(name string) bool {
	return isFirmName(name) && !isAmbiguousName(name)
}

func (t Trail) Into(name string) Trail {
	if isFirmContainer(name) {
		t.owner = name
	}
	t.hinted = t.hinted || isSecretName(name)
	return t
}

func (t Trail) Label(name, value string, near bool) (string, bool) {
	switch {
	case isSecretMember(name, value, t.hinted || near):
		return name, true
	case t.owner != "" && !isDescriptor(name):
		return t.owner, true
	}
	return "", false
}

func (t Trail) hide(name string, member any, near bool, replace func(name, value string) string) (string, bool) {
	text, isText := member.(string)
	if !isText || text == "" {
		return "", false
	}
	label, hides := t.Label(name, text, near)
	if !hides {
		return "", false
	}
	return replace(label, text), true
}

func walk(node any, trail Trail, replace func(name, value string) string) bool {
	changed := false
	switch value := node.(type) {
	case map[string]any:
		near := hasSecretMember(value)
		for _, name := range slices.Sorted(maps.Keys(value)) {
			member := value[name]
			if hidden, isHidden := trail.hide(name, member, near, replace); isHidden {
				value[name], changed = hidden, true
				continue
			}
			changed = walk(member, trail.Into(name), replace) || changed
		}
	case []any:
		for index, member := range value {
			if hidden, isHidden := trail.hide("", member, false, replace); isHidden {
				value[index], changed = hidden, true
				continue
			}
			changed = walk(member, trail, replace) || changed
		}
	}
	return changed
}
