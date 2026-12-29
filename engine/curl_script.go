package engine

import (
	_ "embed"
	"encoding/json"
	"slices"
	"strings"
	"unicode"

	"github.com/kunalgoesbyken/gostman/engine/shell"
	"github.com/kunalgoesbyken/gostman/locales"
)

const shebangStart = "#!"

//go:embed command_wrappers.json
var commandWrappersData []byte

var (
	commandWrappers = loadCommandWrappers()
	nestingWords    = wordSet("do then else elif if while until ! { (")
	commandRunners  = wordSet("xargs parallel watch timeout eval ssh bash sh zsh")
	blockOpeners    = wordSet("for while until if case select")
	blockClosers    = wordSet("done fi esac")
	promptMarks     = wordSet("$ % >")
)

func loadCommandWrappers() map[string][]string {
	var wrappers map[string][]string
	if err := json.Unmarshal(commandWrappersData, &wrappers); err != nil {
		panic(err)
	}
	return wrappers
}

type CurlScriptEntry struct {
	Name     string
	Request  Request
	Notices  []locales.Message
	Err      error
	Position int
}

func HasShebang(text string) bool {
	return strings.HasPrefix(strings.TrimLeftFunc(text, unicode.IsSpace), shebangStart)
}

func scriptCommands(script string, emit func(shell.Command) bool) {
	if !isCmdScript(script) {
		shell.Scan(script, emit)
		return
	}
	position := 0
	for _, line := range cmdLines(cmdUnescapeQuotes(script, true)) {
		tokens := splitWindowsCommandLine(line)
		if len(tokens) == 0 {
			continue
		}
		if !emit(shell.Command{Tokens: tokens, Position: position}) {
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

func (r *scriptReader) entry(command shell.Command) (CurlScriptEntry, bool) {
	words, nested := commandWords(command.Tokens)
	entry, found := curlEntry(command, words, nested || r.depth > 0)
	switch first := command.Tokens[0]; {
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
	scriptCommands(strings.ReplaceAll(script, "\r\n", "\n"), func(command shell.Command) bool {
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
	scriptCommands(strings.ReplaceAll(script, "\r\n", "\n"), func(command shell.Command) bool {
		entry, found = (&scriptReader{}).entry(command)
		return false
	})
	return entry, found
}

func curlEntry(command shell.Command, words []string, nested bool) (CurlScriptEntry, bool) {
	entry := CurlScriptEntry{Name: command.Comment, Position: command.Position}
	curl := len(words) > 0 && isCurlProgram(words[0])
	switch {
	case curl && !nested && !command.Unclosed:
		var read CurlRead
		read, entry.Err = parseCurlTokens(command.WithStdin(words))
		entry.Request, entry.Notices = read.Request, read.Notices
	case curl || containsCurl(command.Tokens, words):
		entry.Err = locales.Errorf(locales.EngineCurlNested, nil)
		if command.Unclosed {
			entry.Err = locales.Errorf(locales.EngineCurlUnclosedQuote, nil)
		}
	default:
		return entry, false
	}
	return entry, true
}

func commandWords(tokens []string) ([]string, bool) {
	nested := false
	for index := 0; index < len(tokens); {
		token := tokens[index]
		valueOptions, wrapper := commandWrappers[token]
		switch {
		case index == 0 && promptMarks[token]:
			index++
		case isAssignment(token):
			index++
		case nestingWords[token] || endsPattern(token):
			nested = true
			index++
		case wrapper:
			next := skipOptions(tokens, index+1, valueOptions)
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

func skipOptions(tokens []string, index int, valueOptions []string) int {
	for index < len(tokens) && isCurlOption(tokens[index]) {
		if slices.Contains(valueOptions, tokens[index]) {
			index++
		}
		index++
	}
	return min(index, len(tokens))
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
		if !shell.IsNameRune(char, position == 0) {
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

type CurlPaste struct {
	Request Request           `json:"request"`
	Notices []locales.Message `json:"notices,omitempty"`
	Others  int               `json:"others"`
}

func ReadCurlPaste(text string) (CurlPaste, error) {
	entries := ParseCurlScript(text, limits.PastedCurls)
	if len(entries) == 0 {
		return CurlPaste{}, locales.Errorf(locales.EngineCurlNotCurl, nil)
	}
	chosen := slices.IndexFunc(entries, func(entry CurlScriptEntry) bool { return entry.Err == nil })
	if chosen < 0 {
		return CurlPaste{}, entries[0].Err
	}
	return CurlPaste{Request: entries[chosen].Request, Notices: entries[chosen].Notices, Others: len(entries) - 1}, nil
}
