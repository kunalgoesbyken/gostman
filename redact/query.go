package redact

import (
	"net/url"
	"strings"
)

const (
	fragmentMark = "#"
	queryMark    = "?"
	pairDivider  = "&"
	assignMark   = "="
)

func MaskURL(address string) string {
	rest, fragment, hasFragment := strings.Cut(address, fragmentMark)
	base, query, hasQuery := strings.Cut(rest, queryMark)
	if hasQuery {
		base += queryMark + maskQuery(query)
	}
	if hasFragment {
		base += fragmentMark + fragment
	}
	return base
}

func maskQuery(query string) string {
	pairs := strings.Split(query, pairDivider)
	for index, pair := range pairs {
		name, _, assigned := strings.Cut(pair, assignMark)
		if assigned && IsSensitiveName(queryName(name)) {
			pairs[index] = name + assignMark + Masked
		}
	}
	return strings.Join(pairs, pairDivider)
}

func queryName(name string) string {
	decoded, err := url.QueryUnescape(name)
	if err != nil {
		return name
	}
	return decoded
}
