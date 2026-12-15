package redact

import (
	"strings"
	"unicode"
	"unicode/utf8"
)

const (
	opaqueLength = 16
	mixedLength  = 8
)

var credentialPrefixes = []string{
	"sk_", "sk-", "rk_",
	"ghp_", "gho_", "ghu_", "ghs_", "ghr_", "github_pat_", "glpat-",
	"xoxb-", "xoxp-", "xoxa-", "xoxr-", "xoxs-",
	"AKIA", "ASIA", "AIza", "eyJ", "npm_", "shpat_", "SG.", "ya29.", "hf_",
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

func looksLikeCredential(value string) bool {
	for _, word := range strings.Fields(value) {
		if isCredentialWord(word) {
			return true
		}
	}
	return false
}
