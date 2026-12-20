package engine

import (
	"encoding/base64"
	"net/url"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine/dynamic"
)

var encoders = map[string]func(string) string{
	"$base64":    func(text string) string { return base64.StdEncoding.EncodeToString([]byte(text)) },
	"$base64Url": func(text string) string { return base64.RawURLEncoding.EncodeToString([]byte(text)) },
	"$urlEncode": url.QueryEscape,
}

func UnencodedName(name string) string {
	invocation, isCall := dynamic.ParseCall(name)
	if !isCall {
		return name
	}
	if _, isEncoder := encoders[invocation.Name]; !isEncoder {
		return name
	}
	return UnencodedName(strings.TrimSpace(invocation.Argument))
}
