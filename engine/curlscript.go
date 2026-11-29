package engine

import (
	"strings"

	"github.com/kunalgoesbyken/gostman/locales"
)

const shebangMark = "!"

var (
	commandWrappers = wordSet("sudo env time command exec nohup")
	nestingWords    = wordSet("do then else elif if while until ! { (")
	commandRunners  = wordSet("xargs parallel watch timeout eval ssh bash sh zsh")
	blockOpeners    = wordSet("for while until if case select")
	blockClosers    = wordSet("done fi esac")
	promptMarks     = wordSet("$ % >")
)

type CurlScriptEntry struct {
	Name     string
	Request  Request
	Err      error
	Position int
}

func scriptComment(text, previous string) string {
	if strings.HasPrefix(text, shebangMark) {
		return previous
	}
	return strings.TrimSpace(text)
}

func scriptCommands(script string, emit func(scriptCommand) bool) {
	if !isCmdScript(script) {
		scanScript(script, emit)
		return
	}
	position := 0
	for _, line := range cmdLines(cmdUnescapeQuotes(script, true)) {
		tokens := crtSplit(line)
		if len(tokens) == 0 {
			continue
		}
		if !emit(scriptCommand{tokens: tokens, position: position}) {
			return
		}
		position++
	}
}

func isCmdScript(script string) bool {
	return isCmdCommand(script) && !HasShebang(script) && !hasBackslashContinuation(script)
}

func hasBackslashContinuation(script string) bool {
	for _, line := range strings.Split(script, "\n") {
		line = strings.TrimRight(line, " \t\r")
		trailing := len(line) - len(strings.TrimRight(line, `\`))
		if trailing%2 == 1 {
			return true
		}
	}
	return false
}

func cmdLines(script string) []string {
	var lines []string
	start, quoted := 0, false
	for index, char := range script {
		switch {
		case char == '"':
			before := script[:index]
			if (len(before)-len(strings.TrimRight(before, "\\")))%2 == 0 {
				quoted = !quoted
			}
		case char == '\n' && !quoted:
			lines = append(lines, script[start:index])
			start = index + 1
		}
	}
	return append(lines, script[start:])
}

type scriptReader struct {
	depth int
}

func (r *scriptReader) entry(command scriptCommand) (CurlScriptEntry, bool) {
	words, nested := commandWords(command.tokens)
	entry, found := curlEntry(command, words, nested || r.depth > 0)
	switch first := command.tokens[0]; {
	case blockOpeners[first]:
		r.depth++
	case blockClosers[first] && r.depth > 0:
		r.depth--
	}
	return entry, found
}

func ParseCurlScript(script string, limit int) []CurlScriptEntry {
	var entries []CurlScriptEntry
	reader := &scriptReader{}
	scriptCommands(strings.ReplaceAll(script, "\r\n", "\n"), func(command scriptCommand) bool {
		if entry, found := reader.entry(command); found {
			entries = append(entries, entry)
		}
		return limit <= 0 || len(entries) < limit
	})
	return entries
}

func LeadingCurl(script string) (CurlScriptEntry, bool) {
	var entry CurlScriptEntry
	var found bool
	scriptCommands(strings.ReplaceAll(script, "\r\n", "\n"), func(command scriptCommand) bool {
		entry, found = (&scriptReader{}).entry(command)
		return false
	})
	return entry, found
}

func curlEntry(command scriptCommand, words []string, nested bool) (CurlScriptEntry, bool) {
	entry := CurlScriptEntry{Name: command.comment, Position: command.position}
	curl := len(words) > 0 && isCurlProgram(words[0])
	switch {
	case curl && !nested && !command.unclosed:
		entry.Request, entry.Err = parseCurlTokens(command.withStdin(words))
	case curl || containsCurl(command.tokens, words):
		entry.Err = locales.Errorf(locales.EngineCurlNested, nil)
		if command.unclosed {
			entry.Err = locales.Errorf(locales.EngineCurlUnclosedQuote, nil)
		}
	default:
		return entry, false
	}
	return entry, true
}

func (c scriptCommand) withStdin(words []string) []string {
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

func commandWords(tokens []string) ([]string, bool) {
	nested := false
	for index := 0; index < len(tokens); {
		token := tokens[index]
		switch {
		case index == 0 && promptMarks[token]:
			index++
		case isAssignment(token):
			index++
		case nestingWords[token] || endsPattern(token):
			nested = true
			index++
		case commandWrappers[token]:
			next := skipOptions(tokens, index+1)
			if token == "command" && next > index+1 && lookupOption(tokens[index+1:next]) {
				return nil, nested
			}
			index = next
		default:
			return tokens[index:], nested
		}
	}
	return nil, nested
}

func endsPattern(token string) bool {
	return strings.HasSuffix(token, ")")
}

func withoutPrompt(tokens []string) []string {
	if len(tokens) > 0 && promptMarks[tokens[0]] {
		return tokens[1:]
	}
	return tokens
}

func skipOptions(tokens []string, index int) int {
	for index < len(tokens) && isCurlOption(tokens[index]) {
		index++
	}
	return index
}

func lookupOption(options []string) bool {
	for _, option := range options {
		if option == "-v" || option == "-V" {
			return true
		}
	}
	return false
}

func isAssignment(token string) bool {
	name, _, found := strings.Cut(token, "=")
	if !found || name == "" {
		return false
	}
	for position, char := range name {
		if !isNameRune(char, position == 0) {
			return false
		}
	}
	return true
}

func containsCurl(tokens, words []string) bool {
	if len(words) > 0 && commandRunners[words[0]] {
		for _, word := range words[1:] {
			if isCurlProgram(firstField(word)) {
				return true
			}
		}
	}
	for index, token := range tokens {
		if substitutesCurl(token, tokens[index+1:]) {
			return true
		}
	}
	return false
}

func substitutesCurl(token string, following []string) bool {
	for _, opener := range []string{"$(", "`"} {
		for rest := token; ; {
			at := strings.LastIndex(rest, opener)
			if at < 0 {
				break
			}
			inside := strings.TrimLeft(rest[at+len(opener):], " \t")
			if inside == "" && len(following) > 0 {
				inside = following[0]
			}
			if isCurlProgram(firstField(strings.TrimLeft(inside, " \t"))) {
				return true
			}
			rest = rest[:at]
		}
	}
	return false
}

func firstField(text string) string {
	fields := strings.FieldsFunc(text, func(char rune) bool {
		return char == ' ' || char == '\t' || char == ')' || char == ';' || char == '`'
	})
	if len(fields) == 0 {
		return ""
	}
	return fields[0]
}
