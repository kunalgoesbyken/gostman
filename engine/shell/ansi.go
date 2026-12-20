package shell

import (
	"strconv"
	"strings"
	"unicode"
)

const digitSymbols = "0123456789abcdef"

var ansiCharacters = map[rune]string{
	'n': "\n", 't': "\t", 'r': "\r", 'a': "\a", 'b': "\b", 'f': "\f", 'v': "\v", 'e': "\x1b", 'E': "\x1b",
}

var ansiNumbers = map[rune]struct{ base, digits int }{
	'x': {16, 2}, 'u': {16, 4}, 'U': {16, 8},
}

func ansiEscape(runes []rune, at int) (string, int) {
	char := runes[at]
	if text, ok := ansiCharacters[char]; ok {
		return text, at
	}
	if number, ok := ansiNumbers[char]; ok {
		if text, end, found := ansiNumber(runes, at+1, number.base, number.digits); found {
			return text, end
		}
		return `\` + string(char), at
	}
	if text, end, found := ansiNumber(runes, at, 8, 3); found {
		return text, end
	}
	return string(char), at
}

func ansiNumber(runes []rune, start, base, digits int) (string, int, bool) {
	end := start
	for end < len(runes) && end-start < digits && isDigitIn(runes[end], base) {
		end++
	}
	if end == start {
		return "", start, false
	}
	value, err := strconv.ParseUint(string(runes[start:end]), base, 32)
	if err != nil {
		return "", start, false
	}
	if value > unicode.MaxRune {
		return string(unicode.ReplacementChar), end - 1, true
	}
	return string(rune(value)), end - 1, true
}

func isDigitIn(char rune, base int) bool {
	return strings.ContainsRune(digitSymbols[:base], unicode.ToLower(char))
}
