package main

import (
	"encoding/json"
	"fmt"
	"sort"

	"github.com/kunalgoesbyken/gostman/engine"
)

const marker = "secret-"

func secretPaths(prefix string, node any, found map[string]string) {
	switch value := node.(type) {
	case map[string]any:
		for name, member := range value {
			secretPaths(prefix+name+".", member, found)
		}
	case string:
		if len(value) > len(marker) && value[:len(marker)] == marker {
			found[prefix[:len(prefix)-1]] = value
		}
	}
}

func init() {
	families["authSecrets"] = func(json.RawMessage) (any, error) {
		var auth engine.Auth
		placeholders := map[string]string{}
		for index, secret := range auth.Secrets() {
			*secret.Value = fmt.Sprintf("%s%d", marker, index)
			placeholders[*secret.Value] = secret.Placeholder
		}
		encoded, err := json.Marshal(auth)
		if err != nil {
			return nil, err
		}
		var tree any
		if err := json.Unmarshal(encoded, &tree); err != nil {
			return nil, err
		}
		found := map[string]string{}
		secretPaths("", tree, found)
		paths := make([]string, 0, len(found))
		for path := range found {
			paths = append(paths, path)
		}
		sort.Strings(paths)
		listed := make([]map[string]string, 0, len(paths))
		for _, path := range paths {
			listed = append(listed, map[string]string{"path": path, "placeholder": placeholders[found[path]]})
		}
		return map[string]any{"secrets": listed, "unlistedSchemeFields": []string{}}, nil
	}
}
