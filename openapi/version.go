package openapi

import (
	"errors"
	"fmt"
	"strconv"
	"strings"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
)

const (
	swaggerPrefix        = "2"
	openAPIPrefix        = "3."
	queryMinorVersion    = 2
	siblingsMinorVersion = 1
)

func ReadVersion(root map[string]any) (version string, swagger bool, err error) {
	if version = versionText(root["swagger"]); version != "" {
		if !strings.HasPrefix(version, swaggerPrefix) {
			return "", false, fmt.Errorf("Swagger %s is not supported", version)
		}
		return version, true, nil
	}
	version = versionText(root["openapi"])
	if version == "" {
		return "", false, errors.New("this is not an OpenAPI document: it has no \"openapi\" or \"swagger\" field")
	}
	if !strings.HasPrefix(version, openAPIPrefix) {
		return "", false, fmt.Errorf("OpenAPI %s is not supported", version)
	}
	return version, false, nil
}

func versionText(value any) string {
	if text, isNumber := NumberText(value); isNumber {
		if !strings.Contains(text, ".") {
			text += ".0"
		}
		return text
	}
	return jsonvalue.AsString(value)
}

func hasQueryMethod(version string) bool {
	return atLeastMinor(version, queryMinorVersion)
}

func keepsRefSiblings(version string) bool {
	return atLeastMinor(version, siblingsMinorVersion)
}

func atLeastMinor(version string, least int) bool {
	rest, ok := strings.CutPrefix(version, openAPIPrefix)
	minor, _, _ := strings.Cut(rest, ".")
	number, err := strconv.Atoi(minor)
	return ok && err == nil && number >= least
}
