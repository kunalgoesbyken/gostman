package openapi

import (
	"errors"
	"fmt"
	"strconv"
	"strings"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
)

const (
	swaggerPrefix     = "2"
	openAPIPrefix     = "3."
	queryMinorVersion = 2
)

func ReadVersion(root map[string]any) (version string, swagger bool, err error) {
	if version = jsonvalue.AsString(root["swagger"]); version != "" {
		if !strings.HasPrefix(version, swaggerPrefix) {
			return "", false, fmt.Errorf("Swagger %s is not supported", version)
		}
		return version, true, nil
	}
	version = jsonvalue.AsString(root["openapi"])
	if version == "" {
		return "", false, errors.New("this is not an OpenAPI document: it has no \"openapi\" or \"swagger\" field")
	}
	if !strings.HasPrefix(version, openAPIPrefix) {
		return "", false, fmt.Errorf("OpenAPI %s is not supported", version)
	}
	return version, false, nil
}

func hasQueryMethod(version string) bool {
	rest, ok := strings.CutPrefix(version, openAPIPrefix)
	minor, _, _ := strings.Cut(rest, ".")
	number, err := strconv.Atoi(minor)
	return ok && err == nil && number >= queryMinorVersion
}
