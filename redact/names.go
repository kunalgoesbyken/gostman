package redact

import (
	_ "embed"
	"encoding/json"
	"strings"
)

const Masked = "***"

//go:embed sensitive_words.json
var sensitiveWordsJSON []byte

var sensitiveWords = loadSensitiveWords()

func loadSensitiveWords() []string {
	var words []string
	if err := json.Unmarshal(sensitiveWordsJSON, &words); err != nil {
		panic("redact: sensitive_words.json is invalid: " + err.Error())
	}
	return words
}

func IsSensitiveName(name string) bool {
	lowered := strings.ToLower(name)
	for _, word := range sensitiveWords {
		if strings.Contains(lowered, word) {
			return true
		}
	}
	return false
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

func IsCredentialHeader(name string) bool {
	return credentialHeaders[strings.ToLower(strings.TrimSpace(name))]
}

func IsSecretHeader(name string, markedPlain bool) bool {
	return IsCredentialHeader(name) || (IsSensitiveName(name) && !markedPlain)
}

const ambiguousName = "key"

func isAmbiguousName(name string) bool {
	return strings.EqualFold(name, ambiguousName)
}

func isSecretName(name string) bool {
	return IsSensitiveName(name) && !isAmbiguousName(name)
}
