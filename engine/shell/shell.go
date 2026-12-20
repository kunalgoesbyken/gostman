package shell

import (
	"strings"
	"unicode"

	"github.com/kunalgoesbyken/gostman/locales"
)

const (
	heredocMark        = "<<"
	stdinToken         = "@-"
	hereStringMark     = "<<<"
	heredocEnds        = ";&|<>()"
	maxStatementTokens = 100000
	shebangMark        = "!"
	variableOpen       = "{{"
	variableClose      = "}}"
)

type Command struct {
	Comment  string
	Tokens   []string
	Position int
	Unclosed bool
	heredocs []*heredoc
}

type heredoc struct {
	delimiter []rune
	stripTabs bool
	expand    bool
	body      string
	found     bool
}

type shellScanner struct {
	runes     []rune
	separate  bool
	emit      func(Command) bool
	tokens    []string
	current   strings.Builder
	inToken   bool
	comment   string
	remarked  bool
	position  int
	heredocs  []*heredoc
	held      []Command
	hereOff   bool
	stopped   bool
	awaitHere bool
}

func Split(command string) ([]string, error) {
	var found Command
	scanner := &shellScanner{runes: []rune(command), emit: func(command Command) bool {
		found = command
		return false
	}}
	if scanner.run() {
		return nil, locales.Errorf(locales.EngineCurlUnclosedQuote, nil)
	}
	return found.WithStdin(found.Tokens), nil
}

func Scan(script string, emit func(Command) bool) {
	(&shellScanner{runes: []rune(script), separate: true, emit: emit}).run()
}

func (s *shellScanner) flush() {
	if !s.inToken {
		return
	}
	word := s.current.String()
	s.current.Reset()
	s.inToken = false
	if s.awaitHere {
		s.awaitHere = false
		s.heredocs = append(s.heredocs, &heredoc{found: true, body: word})
		return
	}
	if !s.separate || len(s.tokens) < maxStatementTokens {
		s.tokens = append(s.tokens, word)
	}
}

func (s *shellScanner) endStatement(unclosed bool) {
	s.flush()
	s.awaitHere = false
	if len(s.tokens) == 0 {
		return
	}
	s.send(Command{Comment: s.comment, Tokens: s.tokens, Position: s.position, Unclosed: unclosed, heredocs: s.heredocs})
	s.position++
	s.tokens, s.comment, s.heredocs = nil, "", nil
}

func (s *shellScanner) endLine() {
	s.flush()
	had := len(s.tokens) > 0
	s.endStatement(false)
	if !had && !s.remarked {
		s.comment = ""
	}
	s.remarked = false
}

func (s *shellScanner) send(command Command) {
	if len(s.held) > 0 || len(command.heredocs) > 0 {
		s.held = append(s.held, command)
		return
	}
	s.deliver(command)
}

func (s *shellScanner) deliver(command Command) {
	if !s.stopped && !s.emit(command) {
		s.stopped = true
	}
}

func (s *shellScanner) release() {
	for _, command := range s.held {
		s.deliver(command)
	}
	s.held = nil
}

func (s *shellScanner) readBodies(at int) int {
	for _, command := range s.held {
		for _, document := range command.heredocs {
			at = s.readBody(document, at)
		}
	}
	s.release()
	return at
}

func (s *shellScanner) readBody(document *heredoc, at int) int {
	if s.hereOff || document.found {
		return at
	}
	var lines []string
	for start := at + 1; start <= len(s.runes); {
		end := start
		for end < len(s.runes) && s.runes[end] != '\n' {
			end++
		}
		line := string(s.runes[start:end])
		if document.stripTabs {
			line = strings.TrimLeft(line, "\t")
		}
		if line == string(document.delimiter) {
			document.found = true
			document.body = strings.Join(lines, "\n")
			if document.expand {
				document.body = expandHeredoc(document.body)
			}
			return end
		}
		lines = append(lines, line)
		start = end + 1
	}
	s.hereOff = true
	return at
}

func (s *shellScanner) startsHeredoc(at int) (int, bool) {
	runes := s.runes
	if s.hereOff || runes[at] != '<' || at+1 >= len(runes) || runes[at+1] != '<' {
		return at, false
	}
	if at > 0 && runes[at-1] == '<' || at+2 < len(runes) && runes[at+2] == '<' {
		return at, false
	}
	document := &heredoc{expand: true}
	index := at + 2
	if index < len(runes) && runes[index] == '-' {
		document.stripTabs = true
		index++
	}
	for index < len(runes) && (runes[index] == ' ' || runes[index] == '\t') {
		index++
	}
	for index < len(runes) {
		char := runes[index]
		switch {
		case char == '\'' || char == '"':
			closing := index + 1
			for closing < len(runes) && runes[closing] != char {
				closing++
			}
			if closing >= len(runes) {
				return at, false
			}
			document.delimiter = append(document.delimiter, runes[index+1:closing]...)
			document.expand = false
			index = closing + 1
		case char == '\\' && index+1 < len(runes):
			document.delimiter = append(document.delimiter, runes[index+1])
			document.expand = false
			index += 2
		case unicode.IsSpace(char) || strings.ContainsRune(heredocEnds, char):
			return s.registerHeredoc(document, index)
		default:
			document.delimiter = append(document.delimiter, char)
			index++
		}
	}
	return s.registerHeredoc(document, index)
}

func (s *shellScanner) registerHeredoc(document *heredoc, end int) (int, bool) {
	if len(document.delimiter) == 0 {
		return end, false
	}
	s.flush()
	s.heredocs = append(s.heredocs, document)
	return end - 1, true
}

func (s *shellScanner) run() bool {
	var (
		runes = s.runes
		quote rune
		ansi  bool
	)
	for i := 0; i < len(runes) && !s.stopped; i++ {
		char := runes[i]
		switch {
		case quote == '\'':
			if char == '\'' {
				quote, ansi = 0, false
			} else if ansi && char == '\\' && i+1 < len(runes) {
				var text string
				text, i = ansiEscape(runes, i+1)
				s.current.WriteString(text)
			} else {
				s.current.WriteRune(char)
			}
		case quote == '"':
			if char == '"' {
				quote = 0
			} else if char == '\\' && i+1 < len(runes) && strings.ContainsRune("\"\\$`\n", runes[i+1]) {
				i++
				if runes[i] != '\n' {
					s.current.WriteRune(runes[i])
				}
			} else if text, last, found := s.variable(i); found {
				s.current.WriteString(text)
				i = last
			} else {
				s.current.WriteRune(char)
			}
		case char == '\'' || char == '"':
			quote, s.inToken = char, true
		case char == '$' && i+1 < len(runes) && runes[i+1] == '\'':
			i++
			quote, ansi, s.inToken = '\'', true, true
		case char == '\\' && i+1 < len(runes):
			if end := lineContinuationEnd(runes, i); end >= 0 {
				i = end
				continue
			}
			i++
			s.current.WriteRune(runes[i])
			s.inToken = true
		case char == '`' && i+1 < len(runes) && runes[i+1] == '\n':
			i++
		case s.separate && char == '\n':
			s.endLine()
			i = s.readBodies(i)
		case s.separate && char == '#' && !s.inToken:
			end := i
			for end < len(runes) && runes[end] != '\n' {
				end++
			}
			if len(s.tokens) == 0 {
				s.comment, s.remarked = comment(string(runes[i+1:end]), s.comment), true
			}
			i = end - 1
		case s.separate && commandEndLength(runes, i, s.inToken) > 0:
			i += commandEndLength(runes, i, s.inToken) - 1
			s.endStatement(false)
		case char == '<' && startsHereString(runes, i):
			s.flush()
			s.awaitHere = true
			i += len(hereStringMark) - 1
		case s.separate && char == '<':
			if last, found := s.startsHeredoc(i); found {
				i = last
				continue
			}
			s.current.WriteRune(char)
			s.inToken = true
		case s.separate && char == '$':
			if text, last, found := s.variable(i); found {
				s.current.WriteString(text)
				i = last
			} else {
				s.current.WriteRune(char)
			}
			s.inToken = true
		case char == ' ' || char == '\t' || char == '\n':
			s.flush()
		default:
			s.current.WriteRune(char)
			s.inToken = true
		}
	}
	if quote != 0 {
		if s.separate {
			s.endStatement(true)
			s.release()
		}
		return !s.separate
	}
	s.remarked = true
	s.endLine()
	s.release()
	return false
}

func lineContinuationEnd(runes []rune, at int) int {
	for index := at + 1; index < len(runes); index++ {
		switch runes[index] {
		case ' ', '\t', '\r':
		case '\n':
			return index
		default:
			return -1
		}
	}
	return -1
}

func startsHereString(runes []rune, at int) bool {
	after := at + len(hereStringMark)
	if after > len(runes) || string(runes[at:after]) != hereStringMark {
		return false
	}
	return (at == 0 || runes[at-1] != '<') && (after == len(runes) || runes[after] != '<')
}

func commandEndLength(runes []rune, at int, inToken bool) int {
	next := rune(0)
	if at+1 < len(runes) {
		next = runes[at+1]
	}
	switch {
	case runes[at] == ';':
		return 1
	case runes[at] == '&' && next == '&':
		return 2
	case runes[at] == '&' && !inToken && next != '>':
		return 1
	case runes[at] == '|' && (next == '|' || next == '&'):
		return 2
	case runes[at] == '|':
		return 1
	}
	return 0
}

func (s *shellScanner) variable(at int) (string, int, bool) {
	if !s.separate {
		return "", at, false
	}
	return variablePlaceholder(s.runes, at)
}

func variablePlaceholder(runes []rune, at int) (string, int, bool) {
	if runes[at] != '$' {
		return "", at, false
	}
	start := at + 1
	braced := start < len(runes) && runes[start] == '{'
	if braced {
		start++
	}
	end := start
	for end < len(runes) && IsNameRune(runes[end], end == start) {
		end++
	}
	if end == start {
		return "", at, false
	}
	if braced {
		if end >= len(runes) || runes[end] != '}' {
			return "", at, false
		}
		return variableOpen + string(runes[start:end]) + variableClose, end, true
	}
	return variableOpen + string(runes[start:end]) + variableClose, end - 1, true
}

func IsNameRune(char rune, first bool) bool {
	return char == '_' || char >= 'a' && char <= 'z' || char >= 'A' && char <= 'Z' || !first && char >= '0' && char <= '9'
}

func expandHeredoc(body string) string {
	runes := []rune(body)
	var out strings.Builder
	for i := 0; i < len(runes); i++ {
		char := runes[i]
		switch {
		case char == '\\' && i+1 < len(runes) && strings.ContainsRune("$`\\\n", runes[i+1]):
			i++
			if runes[i] != '\n' {
				out.WriteRune(runes[i])
			}
		case char == '$':
			if text, last, found := variablePlaceholder(runes, i); found {
				out.WriteString(text)
				i = last
				continue
			}
			out.WriteRune(char)
		default:
			out.WriteRune(char)
		}
	}
	return out.String()
}

func comment(text, previous string) string {
	if strings.HasPrefix(text, shebangMark) {
		return previous
	}
	return strings.TrimSpace(text)
}

func (c Command) WithStdin(words []string) []string {
	var body *heredoc
	for _, document := range c.heredocs {
		if document.found {
			body = document
		}
	}
	if body == nil {
		return words
	}
	fed := make([]string, len(words))
	for index, word := range words {
		fed[index] = word
		if word == stdinToken {
			fed[index] = body.body
		}
	}
	return fed
}
