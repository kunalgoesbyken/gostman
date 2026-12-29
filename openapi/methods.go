package openapi

import "slices"

const queryMethod = "query"

var methodOrder = []string{"get", "put", "post", "delete", "options", "head", "patch", "trace"}

var Methods = append(slices.Clone(methodOrder), queryMethod)

func MethodsOf(root map[string]any) []string {
	if hasQueryMethod(versionText(root["openapi"])) {
		return Methods
	}
	return methodOrder
}

func HasMethod(root map[string]any, method string) bool {
	return slices.Contains(MethodsOf(root), method)
}
