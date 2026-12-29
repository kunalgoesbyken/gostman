package redact

import (
	_ "embed"
	"encoding/json"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"
)

const (
	opaqueLength = 16
	mixedLength  = 8
)

//go:embed token_formats.json
var TokenFormatsJSON []byte

//go:embed random_value.json
var randomValueJSON []byte

type RandomValue struct {
	MinLength  int     `json:"minLength"`
	MaxLength  int     `json:"maxLength"`
	MinEntropy float64 `json:"minEntropy"`
}

var credentialPrefixes = loadCredentialPrefixes()

func loadCredentialPrefixes() []string {
	var formats []struct {
		Prefixes []string `json:"prefixes"`
	}
	if err := json.Unmarshal(TokenFormatsJSON, &formats); err != nil {
		panic("redact: token_formats.json is invalid: " + err.Error())
	}
	var prefixes []string
	for _, format := range formats {
		prefixes = append(prefixes, format.Prefixes...)
	}
	return prefixes
}

func RandomValueLimits() RandomValue {
	var limits RandomValue
	if err := json.Unmarshal(randomValueJSON, &limits); err != nil {
		panic("redact: random_value.json is invalid: " + err.Error())
	}
	return limits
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
