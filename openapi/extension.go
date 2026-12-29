package openapi

import "strings"

const extensionMark = "x-"

func IsExtension(key string) bool {
	return strings.HasPrefix(key, extensionMark)
}
