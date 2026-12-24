package redact

import (
	"cmp"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"unicode"

	"github.com/kunalgoesbyken/gostman/engine/fallback"
)

const (
	urlSeparator    = "://"
	placeholderOpen = "{{"
	placeholderEnd  = "}}"
	labelSeparator  = "."
	pathSeparator   = "/"
	minTopLabel     = 2
	filledReference = "0"
)

func nameWords(name string) []string {
	var words []string
	var current []rune
	runes := []rune(name)
	flush := func() {
		if len(current) > 0 {
			words = append(words, strings.ToLower(string(current)))
			current = nil
		}
	}
	for index, symbol := range runes {
		if !unicode.IsLetter(symbol) && !unicode.IsDigit(symbol) {
			flush()
			continue
		}
		if len(current) > 0 && unicode.IsDigit(symbol) != unicode.IsDigit(runes[index-1]) {
			flush()
		}
		if unicode.IsUpper(symbol) && len(current) > 0 {
			previous := runes[index-1]
			startsWord := unicode.IsLower(previous)
			endsAcronym := unicode.IsUpper(previous) && index+1 < len(runes) && unicode.IsLower(runes[index+1])
			if startsWord || endsAcronym {
				flush()
			}
		}
		current = append(current, symbol)
	}
	flush()
	return words
}

func hasWord(name string, wanted []string) bool {
	return slices.ContainsFunc(nameWords(name), func(word string) bool { return slices.Contains(wanted, word) })
}

func containsAny(lowered string, words []string) bool {
	return slices.ContainsFunc(words, func(word string) bool { return strings.Contains(lowered, word) })
}

func isFirmName(name string) bool {
	lowered := strings.ToLower(name)
	if slices.Contains(sensitiveWords.Exact, strings.TrimSpace(lowered)) || hasWord(name, sensitiveWords.Words) {
		return true
	}
	return containsAny(lowered, slices.DeleteFunc(slices.Clone(sensitiveWords.Contains), func(word string) bool {
		return slices.Contains(sensitiveWords.Ambiguous, word)
	}))
}

func fillReferences(value, filler string) string {
	var filled strings.Builder
	for {
		before, reference, opened := strings.Cut(value, placeholderOpen)
		inner, after, closed := strings.Cut(reference, placeholderEnd)
		if !opened || !closed {
			return filled.String() + value
		}
		filled.WriteString(before + cmp.Or(fallback.Value(inner), filler))
		value = after
	}
}

func isOnlyReferences(value string) bool {
	rest := fillReferences(value, "")
	return rest != value && !strings.ContainsFunc(rest, func(symbol rune) bool { return unicode.IsLetter(symbol) || unicode.IsDigit(symbol) })
}

func isFullAddress(value string) bool {
	if !strings.Contains(value, urlSeparator) {
		return false
	}
	parsed, err := url.Parse(fillReferences(value, filledReference))
	if err != nil || parsed.Host == "" || parsed.User != nil || parsed.Fragment != "" {
		return false
	}
	if slices.ContainsFunc(strings.Split(parsed.Path, pathSeparator), looksLikeCredential) {
		return false
	}
	if _, err := strconv.ParseUint(cmp.Or(parsed.Port(), filledReference), 10, 16); err != nil {
		return false
	}
	query, err := url.ParseQuery(parsed.RawQuery)
	if err != nil {
		return false
	}
	for name, values := range query {
		if looksLikeCredential(name) || slices.ContainsFunc(values, func(item string) bool {
			return item != "" && (IsSensitiveName(name) || looksLikeCredential(item))
		}) {
			return false
		}
	}
	return true
}

func isHostName(value string) bool {
	labels := strings.Split(value, labelSeparator)
	if len(labels) < 2 {
		return false
	}
	for _, label := range labels {
		if label == "" || strings.ContainsFunc(label, func(symbol rune) bool {
			return !unicode.IsLetter(symbol) && !unicode.IsDigit(symbol) && symbol != '-'
		}) {
			return false
		}
	}
	top := labels[len(labels)-1]
	return len(top) >= minTopLabel && !strings.ContainsFunc(top, unicode.IsDigit)
}

func holdsNothingSecret(value string) bool {
	trimmed := strings.TrimSpace(value)
	return trimmed == "" || isOnlyReferences(trimmed) || (!strings.ContainsFunc(trimmed, unicode.IsSpace) && isFullAddress(trimmed))
}

func isPlainValue(value string) bool {
	trimmed := strings.TrimSpace(value)
	return holdsNothingSecret(trimmed) || (!strings.ContainsFunc(trimmed, unicode.IsSpace) && isHostName(trimmed))
}

func endsAmbiguous(word string) bool {
	return slices.ContainsFunc(sensitiveWords.Ambiguous, func(ending string) bool { return strings.HasSuffix(word, ending) })
}

func endsLikeCredential(name string) bool {
	words := slices.DeleteFunc(nameWords(name), func(word string) bool { return !strings.ContainsFunc(word, unicode.IsLetter) })
	if len(words) == 0 {
		return false
	}
	last := words[len(words)-1]
	if endsAmbiguous(last) || (slices.Contains(sensitiveWords.Nouns, last) && slices.ContainsFunc(words, endsAmbiguous)) {
		return true
	}
	return slices.ContainsFunc(sensitiveWords.Nouns, func(noun string) bool {
		qualifier, glued := strings.CutSuffix(last, noun)
		return glued && endsAmbiguous(qualifier)
	})
}

func hasScheme(value string) bool {
	fields := strings.Fields(value)
	return len(fields) > 1 && slices.Contains(sensitiveWords.Schemes, strings.ToLower(fields[0]))
}

func isCredentialValue(value string) bool {
	if hasScheme(value) || slices.ContainsFunc(strings.Fields(value), hasCredentialPrefix) {
		return true
	}
	return !isPlainValue(value) && (strings.Contains(value, urlSeparator) || looksLikeCredential(value))
}

func IsSecretVariable(name, value string) bool {
	switch {
	case isFirmName(name) || (IsSensitiveName(name) && endsLikeCredential(name)):
		return !holdsNothingSecret(value)
	case IsSensitiveName(name):
		return isCredentialValue(value)
	}
	return false
}
