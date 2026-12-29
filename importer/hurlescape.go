package importer

import (
	"fmt"
	"strconv"
	"strings"
	"unicode"
)

const (
	hurlKeyPunctuation = "_-.[]@$"
	hurlSpaceEscape    = `\u{20}`
	hurlUnicodeOpen    = '{'
	hurlUnicodeClose   = '}'
)

var hurlWrittenEscapes = map[rune]string{'\\': `\\`, '#': `\#`, '\b': `\b`, '\f': `\f`, '\n': `\n`, '\r': `\r`, '\t': `\t`}

var hurlValueEscapes = map[byte]rune{
	'\\': '\\', '#': '#', ':': ':', ';': ';', ' ': ' ', '{': '{', '}': '}', '"': '"', '`': '`',
	'b': '\b', 'f': '\f', 'n': '\n', 'r': '\r', 't': '\t',
}

var hurlOnelineEscapes = map[byte]rune{'\\': '\\', '#': '#', '`': '`', 'b': '\b', 'f': '\f'}

func isHurlKeyChar(char rune) bool {
	return char < unicode.MaxASCII && (unicode.IsLetter(char) || unicode.IsDigit(char) || strings.ContainsRune(hurlKeyPunctuation, char))
}

func hurlTemplated(text string, literal func(rune) string) string {
	var out strings.Builder
	walkPlaceholders(text, func(part string) {
		for _, char := range part {
			out.WriteString(literal(char))
		}
	}, func(_, name string) { out.WriteString(hurlPlaceholder(name)) })
	return out.String()
}

func hurlUnicode(char rune) string {
	return fmt.Sprintf(`\u{%x}`, char)
}

func hurlEscaped(char rune) (string, bool) {
	if written, found := hurlWrittenEscapes[char]; found {
		return written, true
	}
	if unicode.IsControl(char) || isUnsafeRune(char) {
		return hurlUnicode(char), true
	}
	return "", false
}

func hurlLine(text string) string {
	written := hurlTemplated(text, func(char rune) string {
		if escaped, found := hurlEscaped(char); found {
			return escaped
		}
		return string(char)
	})
	trimmed := strings.TrimLeft(written, " ")
	body := strings.TrimRight(trimmed, " ")
	return strings.Repeat(hurlSpaceEscape, len(written)-len(trimmed)) + body + strings.Repeat(hurlSpaceEscape, len(trimmed)-len(body))
}

func hurlKey(text string) string {
	return hurlTemplated(text, func(char rune) string {
		switch escaped, found := hurlEscaped(char); {
		case char == ':':
			return `\:`
		case found:
			return escaped
		case isHurlKeyChar(char):
			return string(char)
		}
		return hurlUnicode(char)
	})
}

func hurlFileName(text string) string {
	return hurlTemplated(text, func(char rune) string {
		if escaped, found := hurlEscaped(char); found {
			return escaped
		}
		if strings.ContainsRune("; {}", char) {
			return hurlUnicode(char)
		}
		return string(char)
	})
}

func hurlKeyValue(key, written string) string {
	if written == "" {
		return hurlKey(key) + ":"
	}
	return hurlKey(key) + ": " + written
}

func hurlBareKey(text string) bool {
	bare := text != "" && !strings.HasPrefix(text, "[")
	walkPlaceholders(text, func(part string) {
		bare = bare && !strings.ContainsFunc(part, func(char rune) bool { return !isHurlKeyChar(char) })
	}, func(string, string) {})
	return bare
}

func hurlEscapeLength(text string, at int) int {
	if at+1 >= len(text) {
		return 1
	}
	if text[at+1] == 'u' && at+2 < len(text) && text[at+2] == hurlUnicodeOpen {
		if end := strings.IndexByte(text[at:], hurlUnicodeClose); end > 3 {
			if _, err := strconv.ParseUint(text[at+3:at+end], 16, 32); err == nil {
				return end + 1
			}
		}
	}
	return 2
}

func hurlDecoded(escape string, simple map[byte]rune) string {
	if len(escape) < 2 {
		return escape
	}
	if len(escape) > 2 {
		if code, err := strconv.ParseUint(escape[3:len(escape)-1], 16, 32); err == nil && rune(code) <= unicode.MaxRune {
			return string(rune(code))
		}
		return escape
	}
	if char, found := simple[escape[1]]; found {
		return string(char)
	}
	return escape
}

func hurlDecode(text string, simple map[byte]rune) string {
	if !strings.Contains(text, `\`) {
		return text
	}
	var out strings.Builder
	for at := 0; at < len(text); {
		if text[at] != '\\' {
			out.WriteByte(text[at])
			at++
			continue
		}
		length := hurlEscapeLength(text, at)
		out.WriteString(hurlDecoded(text[at:at+length], simple))
		at += length
	}
	return out.String()
}

func hurlIndex(text string, mark byte) int {
	for at := 0; at < len(text); {
		switch {
		case text[at] == '\\':
			at += hurlEscapeLength(text, at)
		case strings.HasPrefix(text[at:], variableOpen) && strings.Contains(text[at:], variableClose):
			at += strings.Index(text[at:], variableClose) + len(variableClose)
		case text[at] == mark:
			return at
		default:
			at++
		}
	}
	return -1
}

func hurlWrittenKey(text string) bool {
	for at := 0; at < len(text); {
		switch {
		case text[at] == '\\':
			at += hurlEscapeLength(text, at)
		case strings.HasPrefix(text[at:], variableOpen) && strings.Contains(text[at:], variableClose):
			at += strings.Index(text[at:], variableClose) + len(variableClose)
		case isHurlKeyChar(rune(text[at])):
			at++
		default:
			return false
		}
	}
	return true
}

func isHurlPairLine(line string) bool {
	colon := hurlIndex(line, ':')
	return colon > 0 && hurlWrittenKey(strings.TrimSpace(line[:colon]))
}

func hurlRawValue(text string) string {
	if comment := hurlIndex(text, '#'); comment >= 0 {
		text = text[:comment]
	}
	return strings.Trim(text, " \t")
}

func hurlDecodedValue(text string) string {
	return hurlDecode(hurlRawValue(text), hurlValueEscapes)
}

func splitHurlPair(line string) (hurlPair, bool) {
	colon := hurlIndex(line, ':')
	if colon < 0 {
		return hurlPair{}, false
	}
	raw := hurlRawValue(line[colon+1:])
	return hurlPair{key: hurlDecode(strings.TrimSpace(line[:colon]), hurlValueEscapes), value: hurlDecode(raw, hurlValueEscapes), raw: raw}, true
}

func splitPlainPair(line string) (hurlPair, bool) {
	key, value, found := strings.Cut(line, ":")
	value = strings.TrimSpace(value)
	return hurlPair{key: strings.TrimSpace(key), value: value, raw: value}, found
}
