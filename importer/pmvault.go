package importer

import (
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/locales"
)

const (
	vaultReference   = "vault:"
	descriptionField = "description"
)

func vaultReferences(data any) []string {
	found := map[string]bool{}
	collectVaultReferences(data, found)
	names := make([]string, 0, len(found))
	for name := range found {
		names = append(names, name)
	}
	slices.Sort(names)
	return names
}

func collectVaultReferences(value any, found map[string]bool) {
	switch current := value.(type) {
	case string:
		mapPlaceholders(current, func(inner string) string {
			if strings.HasPrefix(inner, vaultReference) && len(inner) > len(vaultReference) {
				found[inner] = true
			}
			return ""
		})
	case map[string]any:
		for key, item := range current {
			if key != descriptionField {
				collectVaultReferences(item, found)
			}
		}
	case []any:
		for _, item := range current {
			collectVaultReferences(item, found)
		}
	}
}

func (c *collector) addVaultSecrets(settings *scope, data any) {
	declared := map[string]bool{}
	for _, variable := range settings.vars {
		declared[variable.Key] = true
	}
	for _, name := range vaultReferences(data) {
		if declared[name] {
			continue
		}
		settings.vars = append(settings.vars, row{Key: name, Enabled: true})
		settings.secrets = append(settings.secrets, name)
		c.flag(locales.ImporterPostmanVault, name)
	}
}
