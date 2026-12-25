package openapi

import (
	"slices"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
)

const queryMethod = "query"

var methodOrder = []string{"get", "put", "post", "delete", "options", "head", "patch", "trace"}

var Methods = append(slices.Clone(methodOrder), queryMethod)

func MethodsOf(root map[string]any) []string {
	if hasQueryMethod(jsonvalue.AsString(root["openapi"])) {
		return Methods
	}
	return methodOrder
}

func HasMethod(root map[string]any, method string) bool {
	return slices.Contains(MethodsOf(root), method)
}
