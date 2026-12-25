package importer

import (
	"encoding/json"
	"errors"
	"path"
	"strings"

	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/loopback"
)

const (
	scannedLines  = 50
	scannedBytes  = 1000
	postmanKeyTag = "PMAK-"
)

var (
	structuredExtensions = setOf(".json", ".yml", ".yaml", ".har", ".xml", ".wsdl", ".xsd", ".raml", ".apib")
	powershellCommands   = setOf("invoke-restmethod", "invoke-webrequest", "irm", "iwr")
	declarations         = setOf("const", "let", "var")
)

func hasStructuredName(name string) bool {
	return structuredExtensions[path.Ext(strings.ToLower(name))]
}

func isShellScript(name string) bool {
	return path.Ext(strings.ToLower(name)) == shellExtension
}

func describeText(original, trimmed string, decodeErr error) error {
	if code, found := pastedTool(trimmed); found {
		return locales.Errorf(code, nil)
	}
	if decodeErr != nil && (trimmed[0] == '{' || trimmed[0] == '[') {
		return locales.Errorf(locales.ImporterPastedToolInvalidJson, locales.Params{"line": jsonLine(original, trimmed, decodeErr)})
	}
	return nil
}

func jsonLine(original, trimmed string, decodeErr error) int {
	offset := len(trimmed)
	var syntax *json.SyntaxError
	if errors.As(decodeErr, &syntax) {
		offset = min(max(int(syntax.Offset)-1, 0), len(trimmed))
	}
	before := 0
	if start := strings.Index(original, trimmed); start > 0 {
		before = strings.Count(original[:start], "\n")
	}
	return before + strings.Count(trimmed[:offset], "\n") + 1
}

func pastedTool(text string) (locales.Code, bool) {
	var lines []string
	for _, line := range strings.SplitN(text, "\n", scannedLines*4) {
		if trimmed := strings.TrimSpace(line); trimmed != "" && len(lines) < scannedLines {
			lines = append(lines, trimmed[:min(len(trimmed), scannedBytes)])
		}
	}
	if len(lines) == 0 {
		return "", false
	}
	first := strings.Fields(lines[0])
	switch word := strings.ToLower(first[0]); {
	case strings.HasPrefix(first[0], postmanKeyTag):
		return locales.ImporterPastedToolPostmanKey, true
	case word == "wget":
		return locales.ImporterPastedToolWget, true
	case (word == "http" || word == "https") && hasHostWord(first[1:]):
		return locales.ImporterPastedToolHttpie, true
	}
	for _, line := range lines {
		switch {
		case isPowerShellLine(line):
			return locales.ImporterPastedToolPowershell, true
		case isFetchLine(line):
			return locales.ImporterPastedToolJavascript, true
		case isRequestsLine(line):
			return locales.ImporterPastedToolPython, true
		}
	}
	return "", false
}

func hasHostWord(words []string) bool {
	for _, word := range words {
		switch {
		case strings.Contains(word, "://"), strings.HasPrefix(word, ":"), strings.HasPrefix(word, "/"):
			return true
		case !strings.ContainsAny(word, "=@") && (strings.Contains(word, ".") || strings.HasPrefix(strings.ToLower(word), loopback.LocalName)):
			return true
		}
	}
	return false
}

func afterAssignment(line string) string {
	left, right, found := strings.Cut(line, "=")
	if !found || strings.HasPrefix(right, "=") || strings.ContainsAny(left, "(\"'") {
		return line
	}
	words := strings.Fields(left)
	if len(words) == 0 || len(words) > 2 || len(words) == 2 && !declarations[words[0]] {
		return line
	}
	return strings.TrimSpace(right)
}

func isPowerShellLine(line string) bool {
	rest := line
	if strings.HasPrefix(line, "$") {
		rest = afterAssignment(line)
	}
	fields := strings.Fields(rest)
	return len(fields) > 0 && (powershellCommands[strings.ToLower(fields[0])] || strings.HasPrefix(rest, "@{") && rest != line)
}

func isFetchLine(line string) bool {
	rest := afterAssignment(line)
	rest = strings.TrimSpace(strings.TrimPrefix(rest, "await "))
	return strings.HasPrefix(rest, "fetch(") || strings.HasPrefix(rest, "axios(") || strings.HasPrefix(rest, "axios.")
}

func isRequestsLine(line string) bool {
	fields := strings.Fields(line)
	if len(fields) >= 2 && (fields[0] == "import" && strings.TrimSuffix(fields[1], ",") == "requests" || fields[0] == "from" && fields[1] == "requests") {
		return true
	}
	rest := afterAssignment(line)
	return strings.HasPrefix(rest, "requests.") && strings.Contains(rest, "(")
}
