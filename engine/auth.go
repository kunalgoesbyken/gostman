package engine

import (
	"net/url"
	"sort"
	"strings"

	"github.com/kunalgoesbyken/gostman/locales"
)

func signRequest(auth Auth, substitute func(string) string, method string, target *url.URL, headers []pair, body []byte) ([]pair, []byte, error) {
	switch auth.Type {
	case AuthAWSV4:
		signed, err := signSigV4(auth.AWS, substitute, method, target, headers, body)
		return signed, body, err
	case AuthOAuth1:
		return signOAuth1(auth.OAuth1, substitute, method, target, headers, body)
	case AuthEdgeGrid:
		signed, err := signEdgeGrid(auth.EdgeGrid, substitute, method, target, headers, body)
		return signed, body, err
	case AuthHawk:
		signed, err := signHawk(auth.Hawk, substitute, method, target, headers, body)
		return signed, body, err
	default:
		return headers, body, nil
	}
}

func checkSigning(scheme string, required []pair, optional ...string) (bool, error) {
	var missing []string
	touched := false
	for _, value := range optional {
		touched = touched || strings.TrimSpace(value) != ""
	}
	for _, field := range required {
		if strings.TrimSpace(field.value) == "" {
			missing = append(missing, field.key)
		} else {
			touched = true
		}
	}
	switch {
	case len(missing) == 0:
		return true, nil
	case !touched:
		return false, nil
	}
	return false, locales.Errorf(locales.EngineSigningFieldsMissing, locales.Params{"scheme": scheme, "fields": strings.Join(missing, ", "), "count": len(missing)})
}

func canonicalQuery(params []pair) string {
	encoded := make([][2]string, 0, len(params))
	for _, param := range params {
		encoded = append(encoded, [2]string{percentEncode(param.key), percentEncode(param.value)})
	}
	sort.Slice(encoded, func(i, j int) bool {
		if encoded[i][0] != encoded[j][0] {
			return encoded[i][0] < encoded[j][0]
		}
		return encoded[i][1] < encoded[j][1]
	})
	parts := make([]string, len(encoded))
	for i, entry := range encoded {
		parts[i] = entry[0] + "=" + entry[1]
	}
	return strings.Join(parts, "&")
}
