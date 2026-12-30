package redact

import (
	_ "embed"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
)

const (
	opaqueLength = 16
	mixedLength  = 8
)

//go:embed token_formats.json
var tokenFormatsJSON []byte

//go:embed random_value.json
var randomValueJSON []byte

type RandomValue struct {
	MinLength  int     `json:"minLength"`
	MaxLength  int     `json:"maxLength"`
	MinEntropy float64 `json:"minEntropy"`
}

type TokenFormat struct {
	ID       string   `json:"id"`
	Prefixes []string `json:"prefixes"`
	MinBody  int      `json:"minBody"`
	MaxBody  int      `json:"maxBody"`
	Charset  []string `json:"charset"`
	Segments int      `json:"segments"`
}

var TokenFormats = jsonvalue.Embedded[[]TokenFormat](tokenFormatsJSON)

var credentialPrefixes = loadCredentialPrefixes()

func loadCredentialPrefixes() []string {
	var prefixes []string
	for _, format := range TokenFormats {
		prefixes = append(prefixes, format.Prefixes...)
	}
	return prefixes
}

func RandomValueLimits() RandomValue {
	return jsonvalue.Embedded[RandomValue](randomValueJSON)
}

func HasCredentialPrefix(value string) bool {
	return slices.ContainsFunc(strings.Fields(value), hasCredentialPrefix)
}

func hasCredentialPrefix(word string) bool {
	for _, prefix := range credentialPrefixes {
		if strings.HasPrefix(word, prefix) {
			return true
		}
	}
	return false
}

func isCredentialWord(word string) bool {
	if hasCredentialPrefix(word) {
		return true
	}
	length := utf8.RuneCountInString(word)
	if length >= opaqueLength {
		return true
	}
	return length >= mixedLength && strings.ContainsFunc(word, unicode.IsLetter) && strings.ContainsFunc(word, unicode.IsDigit)
}

func LooksLikeCredential(value string) bool {
	for _, word := range strings.Fields(value) {
		if isCredentialWord(word) {
			return true
		}
	}
	return false
}
