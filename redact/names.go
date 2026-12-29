package redact

import (
	_ "embed"
	"encoding/json"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
)

const Masked = "***"

//go:embed sensitive_words.json
var sensitiveWordsJSON []byte

type sensitiveNames struct {
	Contains    []string `json:"contains"`
	Exact       []string `json:"exact"`
	Words       []string `json:"words"`
	Ambiguous   []string `json:"ambiguous"`
	Plain       []string `json:"plain"`
	Nouns       []string `json:"credentialNouns"`
	Schemes     []string `json:"schemes"`
	Descriptors []string `json:"descriptors"`
}

var sensitiveWords = loadSensitiveWords()

func loadSensitiveWords() sensitiveNames {
	var names sensitiveNames
	if err := json.Unmarshal(sensitiveWordsJSON, &names); err != nil {
		panic("redact: sensitive_words.json is invalid: " + err.Error())
	}
	return names
}

func IsSensitiveName(name string) bool {
	lowered := strings.ToLower(name)
	if slices.Contains(sensitiveWords.Exact, strings.TrimSpace(lowered)) {
		return true
	}
	return containsAny(lowered, sensitiveWords.Contains) || hasWord(name, sensitiveWords.Words)
}

//go:embed credential_headers.json
var credentialHeadersJSON []byte

var credentialHeaders = loadCredentialHeaders()

func loadCredentialHeaders() map[string]bool {
	var names []string
	if err := json.Unmarshal(credentialHeadersJSON, &names); err != nil {
		panic("redact: credential_headers.json is invalid: " + err.Error())
	}
	headers := make(map[string]bool, len(names))
	for _, name := range names {
		headers[name] = true
	}
	return headers
}

func IsCredentialScheme(word string) bool {
	return slices.Contains(sensitiveWords.Schemes, strings.ToLower(word))
}

func isDescriptor(name string) bool {
	return slices.Contains(sensitiveWords.Descriptors, strings.ToLower(name))
}

//go:embed private_response_headers.json
var privateResponseHeadersJSON []byte

var PrivateResponseHeaders = jsonvalue.Embedded[[]string](privateResponseHeadersJSON)

func IsPrivateResponseHeader(name string) bool {
	return slices.Contains(PrivateResponseHeaders, strings.ToLower(strings.TrimSpace(name)))
}

func IsCredentialHeader(name string) bool {
	return credentialHeaders[strings.ToLower(strings.TrimSpace(name))]
}

func IsPlainName(name string) bool {
	return slices.Contains(sensitiveWords.Plain, strings.ToLower(strings.TrimSpace(name)))
}

func IsSecretHeader(name string, markedPlain bool) bool {
	return IsCredentialHeader(name) || (IsSensitiveName(name) && !markedPlain && !IsPlainName(name))
}

const ambiguousName = "key"

func isAmbiguousName(name string) bool {
	return strings.EqualFold(name, ambiguousName)
}

func isSecretName(name string) bool {
	return IsSensitiveName(name) && !isAmbiguousName(name)
}
