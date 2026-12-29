package engine

import "strings"

type stringScan struct {
	inside  bool
	escaped bool
}

func (s *stringScan) consume(c byte) bool {
	if s.inside {
		switch {
		case s.escaped:
			s.escaped = false
		case c == '\\':
			s.escaped = true
		case c == '"':
			s.inside = false
		}
		return true
	}
	if c == '"' {
		s.inside = true
		return true
	}
	return false
}

func StripJSONComments(input string) string {
	if !strings.ContainsAny(input, "/,") {
		return input
	}
	stripped := stripComments(input)
	if stripped == input {
		return input
	}
	stripped = dropTrailingCommas(stripped)
	if strings.TrimSpace(stripped) == "" {
		return ""
	}
	return stripped
}

func stripComments(input string) string {
	out := make([]byte, 0, len(input))
	lineStart := 0
	lineHasCode := false
	var scan stringScan

	for i := 0; i < len(input); i++ {
		c := input[i]
		if scan.consume(c) {
			out = append(out, c)
			lineHasCode = true
			continue
		}

		if c == '/' && i+1 < len(input) && input[i+1] == '/' {
			i += 2
			for i < len(input) && input[i] != '\n' && input[i] != '\r' {
				i++
			}
			if !lineHasCode {
				out = out[:lineStart]
				i = advancePastLineBreak(input, i) - 1
				continue
			}
			trimHorizontalSpace(&out, lineStart)
			if i < len(input) {
				lineEnd := advancePastLineBreak(input, i)
				out = append(out, input[i:lineEnd]...)
				i = lineEnd - 1
				lineStart = len(out)
				lineHasCode = false
			}
			continue
		}

		if c == '/' && i+1 < len(input) && input[i+1] == '*' {
			i += 2
			for i+1 < len(input) && !(input[i] == '*' && input[i+1] == '/') {
				i++
			}
			i = min(i+2, len(input))
			if !lineHasCode {
				rest := skipHorizontalSpace(input, i)
				if rest == len(input) || input[rest] == '\r' || input[rest] == '\n' {
					out = out[:lineStart]
					i = advancePastLineBreak(input, rest) - 1
					continue
				}
			}
			i--
			continue
		}

		out = append(out, c)
		if c == '\n' || (c == '\r' && (i+1 == len(input) || input[i+1] != '\n')) {
			lineStart = len(out)
			lineHasCode = false
		} else if c != ' ' && c != '\t' && c != '\r' {
			lineHasCode = true
		}
	}
	return string(out)
}

func dropTrailingCommas(input string) string {
	out := make([]byte, 0, len(input))
	var scan stringScan

	for i := 0; i < len(input); i++ {
		c := input[i]
		if !scan.consume(c) && c == ',' && isTrailingComma(input, i+1) {
			continue
		}
		out = append(out, c)
	}
	return string(out)
}

func isTrailingComma(input string, after int) bool {
	for ; after < len(input); after++ {
		switch input[after] {
		case ' ', '\t', '\r', '\n':
		case '}', ']':
			return true
		default:
			return false
		}
	}
	return false
}

func trimHorizontalSpace(out *[]byte, floor int) {
	end := len(*out)
	for end > floor && ((*out)[end-1] == ' ' || (*out)[end-1] == '\t') {
		end--
	}
	*out = (*out)[:end]
}

func skipHorizontalSpace(input string, at int) int {
	for at < len(input) && (input[at] == ' ' || input[at] == '\t') {
		at++
	}
	return at
}

func advancePastLineBreak(input string, at int) int {
	if at < len(input) && input[at] == '\r' {
		at++
	}
	if at < len(input) && input[at] == '\n' {
		at++
	}
	return at
}
