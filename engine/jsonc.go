package engine

import "strings"

func StripJSONComments(input string) string {
	if !strings.ContainsAny(input, "/,") {
		return input
	}
	stripped := dropTrailingCommas(stripComments(input))
	if strings.TrimSpace(stripped) == "" {
		return ""
	}
	return stripped
}

func stripComments(input string) string {
	out := make([]byte, 0, len(input))
	lineStart := 0
	lineHasCode := false
	inString := false
	escaped := false

	for i := 0; i < len(input); i++ {
		c := input[i]
		if inString {
			out = append(out, c)
			lineHasCode = true
			if escaped {
				escaped = false
			} else if c == '\\' {
				escaped = true
			} else if c == '"' {
				inString = false
			}
			continue
		}

		if c == '"' {
			inString = true
			lineHasCode = true
			out = append(out, c)
			continue
		}

		if c == '/' && i+1 < len(input) && input[i+1] == '/' {
			i += 2
			for i < len(input) && input[i] != '\n' {
				i++
			}
			if !lineHasCode {
				out = out[:lineStart]
				continue
			}
			trimHorizontalSpace(&out, lineStart)
			if i < len(input) {
				if i > 0 && input[i-1] == '\r' {
					out = append(out, '\r')
				}
				out = append(out, '\n')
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
			if i+1 < len(input) {
				i += 2
			} else {
				i = len(input)
			}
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
		if c == '\n' {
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
	inString := false
	escaped := false

	for i := 0; i < len(input); i++ {
		c := input[i]
		if inString {
			out = append(out, c)
			if escaped {
				escaped = false
			} else if c == '\\' {
				escaped = true
			} else if c == '"' {
				inString = false
			}
			continue
		}

		if c == '"' {
			inString = true
			out = append(out, c)
			continue
		}

		if c == ',' && isTrailingComma(input, i+1) {
			continue
		}

		out = append(out, c)
	}
	return string(out)
}

func isTrailingComma(input string, after int) bool {
	for after < len(input) {
		switch input[after] {
		case ' ', '\t', '\r', '\n':
			after++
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
