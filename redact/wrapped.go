package redact

import "strings"

var lineBreaks = []string{"\r\n", "\n", "\r", `\r\n`, `\n`, `\r`}

const wrapMargin = 2

func breakLength(text string, index int) int {
	for _, candidate := range lineBreaks {
		if strings.HasPrefix(text[index:], candidate) {
			return len(candidate)
		}
	}
	return 0
}

type unwrapped struct {
	text   string
	origin []int
}

func unwrap(text string) (unwrapped, bool) {
	if !strings.ContainsAny(text, "\r\n\\") {
		return unwrapped{}, false
	}
	var kept strings.Builder
	origin := make([]int, 0, len(text))
	broken := false
	for index := 0; index < len(text); {
		if skip := breakLength(text, index); skip > 0 {
			index += skip
			broken = true
			continue
		}
		kept.WriteByte(text[index])
		origin = append(origin, index)
		index++
	}
	return unwrapped{text: kept.String(), origin: origin}, broken
}

func (u unwrapped) occurrences(wanted form) []span {
	var found []span
	for offset := 0; ; {
		index := strings.Index(u.text[offset:], wanted.text)
		if index < 0 {
			return found
		}
		start := offset + index
		end := start + len(wanted.text)
		found = append(found, span{start: u.origin[start], end: u.origin[end-1] + 1, width: len(wanted.text), label: wanted.label})
		offset = start + 1
	}
}
