package redact

func MapSensitive(node any, replace func(name, value string) string) bool {
	return walk(node, false, replace)
}

func MapSensitiveNames(node any, replace func(name, value string) string) bool {
	return walk(node, true, replace)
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
	return hinted || !isAmbiguousName(name) || looksLikeCredential(value)
}

func walk(node any, hinted bool, replace func(name, value string) string) bool {
	changed := false
	switch value := node.(type) {
	case map[string]any:
		near := hinted || hasSecretMember(value)
		for name, member := range value {
			if text, isText := member.(string); isText && text != "" && isSecretMember(name, text, near) {
				value[name], changed = replace(name, text), true
				continue
			}
			changed = walk(member, hinted || isSecretName(name), replace) || changed
		}
	case []any:
		for _, member := range value {
			changed = walk(member, hinted, replace) || changed
		}
	}
	return changed
}
