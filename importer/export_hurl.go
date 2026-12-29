package importer

import (
	"encoding/json"
	"fmt"
	"regexp"
	"strconv"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	ExportHurl         = "hurl"
	hurlRootStem       = "requests"
	hurlAnyStatus      = "HTTP *"
	hurlCommentMark    = "# "
	hurlJSONRoot       = "$"
	hurlBodyRoot       = "res.body"
	hurlHeaderPrefix   = "res.headers"
	hurlNoteProtocol   = "This %s request has no Hurl form and was left out."
	hurlNoteAuth       = "The %s authentication of this request is not written to Hurl files."
	hurlNoteBody       = "left out, the body has a ``` line that Hurl files cannot hold"
	hurlNoteAssertLeft = "left out, no Hurl form: %s %s %s"
	hurlNoteCapture    = "left out, no Hurl form: capture %s"
)

var hurlAssertOperators = map[string]string{
	"eq": "==", "neq": "!=", "gt": ">", "gte": ">=", "lt": "<", "lte": "<=", "contains": "contains",
	"startsWith": "startsWith", "endsWith": "endsWith", "matches": "matches", "notContains": "not contains",
}

var hurlUnaryOperators = map[string]string{
	"isDefined": "exists", "isUndefined": "not exists", "isEmpty": "isEmpty", "isNotEmpty": "not isEmpty",
	"isString": "isString", "isNumber": "isNumber", "isBoolean": "isBoolean", "isArray": "isCollection",
}

func exportHurl(collection workspace.Collection, left *flagSet) []File {
	tree := buildTree(collection)
	var files []File
	if requests := tree.requests[""]; len(requests) > 0 {
		files = append(files, File{Name: hurlRootStem + hurlExtension, Text: hurlFileText(requests, left)})
	}
	used := map[string]bool{hurlRootStem: true}
	render := func(_ struct{}, requests []workspace.Request) string { return hurlFileText(requests, left) }
	files = append(files, folderFiles(tree, "", "", hurlExtension, struct{}{}, used, 0, hurlScope, render)...)
	if len(files) == 0 {
		return []File{{Name: hurlRootStem + hurlExtension}}
	}
	return files
}

func hurlScope(_ workspace.Folder, scope struct{}) struct{} {
	return scope
}

func hurlFileText(requests []workspace.Request, left *flagSet) string {
	entries := make([]string, 0, len(requests))
	for _, request := range requests {
		entries = append(entries, hurlEntryText(request, left))
	}
	return strings.Join(entries, "\n")
}

func hurlPlaceholder(inner string) string {
	if inner == "$guid" || inner == "$uuid" {
		return variableOpen + "newUuid" + variableClose
	}
	return variableOpen + inner + variableClose
}

func hurlComment(text string) string {
	return hurlCommentMark + oneLine(text)
}

func hurlQuotedArg(text string) string {
	return `"` + strings.NewReplacer(`\`, `\\`, `"`, `\"`).Replace(singleLine(text)) + `"`
}

var hurlHeaderToken = regexp.MustCompile(`^[A-Za-z0-9!#$%&'*+.^_|~-]+$`)

var hurlCaptureName = regexp.MustCompile(`^[A-Za-z0-9_-]+$`)

func hurlEntryText(request workspace.Request, left *flagSet) string {
	lines := []string{hurlComment(request.Name)}
	if protocol := unwrittenProtocol(request); protocol != "" {
		return strings.Join(append(lines, hurlComment(fmt.Sprintf(hurlNoteProtocol, protocol))), "\n") + "\n"
	}
	basic, basicWritten := hurlBasicAuth(request.Auth)
	if basicWritten {
		request.Auth = engine.Auth{}
		request.Headers = jsonList(withoutHeader(readRows(request.Headers), authorizationHeader))
	}
	method, address, headers, _, note := httpRequestText(request, standardCredentials)
	if note != "" && request.Auth.Type != engine.AuthKerberos {
		lines = append(lines, hurlComment(fmt.Sprintf(hurlNoteAuth, request.Auth.Type)))
		left.flag(locales.ImporterExportAuthLeft, request.Name)
	}
	body, bodyNote := hurlBody(request, left)
	if bodyNote != "" {
		left.flag(locales.ImporterExportFenceLeft, request.Name)
		lines = append(lines, hurlComment(bodyNote))
	}
	if request.BodyType == engine.BodyMultipart || request.BodyType == engine.BodyForm {
		headers = withoutContentType(headers)
	}
	lines = append(lines, method+" "+hurlLine(address))
	for _, header := range headers {
		if !hurlHeaderToken.MatchString(header.Key) {
			left.flagUnique(locales.ImporterExportKeysLeft, header.Key)
			continue
		}
		lines = append(lines, hurlKeyValue(header.Key, hurlLine(header.Value)))
	}
	lines = append(lines, basic...)
	lines = append(lines, hurlOptionLines(request)...)
	lines = append(lines, body.sections...)
	if body.text != "" {
		lines = append(lines, body.text)
	}
	assertions, unwritten := hurlAssertLines(request.Assertions, left)
	captures, skipped := hurlCaptureLines(request.Extractors, left)
	if len(assertions) > 0 || len(captures) > 0 {
		lines = append(lines, "", hurlAnyStatus)
	}
	if len(assertions) > 0 {
		lines = append(lines, "[Asserts]")
		lines = append(lines, assertions...)
	}
	if len(captures) > 0 {
		lines = append(lines, "[Captures]")
		lines = append(lines, captures...)
	}
	for _, comment := range append(unwritten, skipped...) {
		lines = append(lines, hurlComment(comment))
	}
	return strings.Join(lines, "\n") + "\n"
}

func hurlBasicAuth(auth engine.Auth) ([]string, bool) {
	if auth.Type != engine.AuthBasic || !hurlBareKey(auth.Username) {
		return nil, false
	}
	return []string{"[BasicAuth]", hurlKeyValue(auth.Username, hurlLine(auth.Password))}, true
}

func hurlOptionLines(request workspace.Request) []string {
	var lines []string
	if request.Auth.Type == engine.AuthKerberos {
		lines = append(lines, "negotiate: true")
	}
	if !request.Options.NoFollowRedirects {
		lines = append(lines, "location: true")
	}
	if timeout, set := exportedTimeoutMs(request.Options); set {
		lines = append(lines, "max-time: "+strconv.Itoa((timeout+999)/1000))
	}
	if len(lines) == 0 {
		return nil
	}
	return append([]string{"[Options]"}, lines...)
}

type hurlBodyParts struct {
	sections []string
	text     string
}

func hurlBody(request workspace.Request, left *flagSet) (hurlBodyParts, string) {
	switch request.BodyType {
	case engine.BodyForm:
		return hurlBodyParts{sections: hurlPairLines("[Form]", enabledRows(readRows(request.Body)), false, left)}, ""
	case engine.BodyMultipart:
		return hurlBodyParts{sections: hurlPairLines("[MultipartFormData]", enabledRows(readRows(request.Body)), true, left)}, ""
	case engine.BodyJSON, engine.BodyText, engine.BodyXML:
		text := strings.TrimSpace(normalizeNewlines(request.Body))
		if text == "" {
			return hurlBodyParts{}, ""
		}
		written, ok := hurlBodyText(text, request.BodyType)
		if !ok {
			return hurlBodyParts{}, hurlNoteBody
		}
		return hurlBodyParts{text: written}, ""
	}
	return hurlBodyParts{}, ""
}

func hurlBodyText(text, bodyType string) (string, bool) {
	text = mapPlaceholders(text, hurlPlaceholder)
	if bodyType == engine.BodyJSON && json.Valid([]byte(text)) && (strings.HasPrefix(text, "{") || strings.HasPrefix(text, "[")) {
		return text, true
	}
	if strings.Contains(text, "```") {
		return "", false
	}
	return "```\n" + text + "\n```", true
}

func hurlPairLines(section string, rows []row, files bool, left *flagSet) []string {
	if len(rows) == 0 {
		return nil
	}
	lines := []string{section}
	for _, candidate := range rows {
		value := hurlLine(candidate.Value)
		if files && candidate.Type == rowTypeFile {
			value = "file," + hurlFileName(attachedName(candidate.FileName)) + ";"
		} else if strings.HasPrefix(strings.TrimSpace(value), "file,") || strings.HasPrefix(strings.TrimSpace(value), "base64,") {
			left.flagUnique(locales.ImporterExportKeysLeft, candidate.Key)
			continue
		}
		lines = append(lines, hurlKeyValue(candidate.Key, value))
	}
	return lines
}

func hurlAssertLines(source string, left *flagSet) ([]string, []string) {
	var rows []assertion
	if source == "" || json.Unmarshal([]byte(source), &rows) != nil {
		return nil, nil
	}
	var lines, unwritten []string
	for _, candidate := range rows {
		if !candidate.Enabled || strings.TrimSpace(candidate.Expression) == "" {
			continue
		}
		line, ok := hurlAssertLine(candidate)
		if !ok {
			left.flagUnique(locales.ImporterExportKeysLeft, candidate.Expression)
			unwritten = append(unwritten, fmt.Sprintf(hurlNoteAssertLeft, candidate.Expression, candidate.Operator, candidate.Value))
			continue
		}
		lines = append(lines, line)
	}
	return lines, unwritten
}

func hurlQueryOf(expression string) (string, bool, bool) {
	expression = strings.TrimSpace(expression)
	switch {
	case expression == "res.status":
		return "status", true, true
	case expression == "res.responseTime":
		return "duration", true, true
	case expression == "res.url":
		return "url", false, true
	case expression == hurlBodyRoot:
		return "body", false, true
	case strings.HasPrefix(expression, hurlHeaderPrefix):
		return hurlHeaderQuery(strings.TrimPrefix(expression, hurlHeaderPrefix))
	case strings.HasPrefix(expression, hurlBodyRoot+".") || strings.HasPrefix(expression, hurlBodyRoot+"["):
		return "jsonpath " + hurlQuotedArg(hurlJSONRoot+strings.TrimPrefix(expression, hurlBodyRoot)), false, true
	}
	return "", false, false
}

func hurlHeaderQuery(rest string) (string, bool, bool) {
	name := ""
	switch {
	case strings.HasPrefix(rest, `["`) && strings.HasSuffix(rest, `"]`):
		name = rest[2 : len(rest)-2]
	case strings.HasPrefix(rest, "['") && strings.HasSuffix(rest, "']"):
		name = rest[2 : len(rest)-2]
	case strings.HasPrefix(rest, "."):
		name = rest[1:]
	}
	return "header " + hurlQuotedArg(name), false, name != ""
}

func hurlAssertLine(candidate assertion) (string, bool) {
	query, numeric, ok := hurlQueryOf(candidate.Expression)
	if !ok {
		return "", false
	}
	if word, unary := hurlUnaryOperators[candidate.Operator]; unary {
		return query + " " + word, true
	}
	if candidate.Operator == "length" && strings.HasPrefix(query, "jsonpath") {
		return query + " count == " + hurlLiteral(candidate.Value, true), true
	}
	word, known := hurlAssertOperators[candidate.Operator]
	if !known {
		return "", false
	}
	isNumber := numeric || candidate.Operator != "contains" && candidate.Operator != "notContains" && candidate.Operator != "startsWith" && candidate.Operator != "endsWith" && candidate.Operator != "matches"
	return query + " " + word + " " + hurlLiteral(candidate.Value, isNumber), true
}

func hurlLiteral(value string, bare bool) string {
	trimmed := strings.TrimSpace(value)
	if _, err := strconv.ParseFloat(trimmed, 64); err == nil && bare {
		return trimmed
	}
	if bare && (trimmed == "true" || trimmed == "false" || trimmed == "null") {
		return trimmed
	}
	var out strings.Builder
	encoder := json.NewEncoder(&out)
	encoder.SetEscapeHTML(false)
	if encoder.Encode(mapPlaceholders(singleLine(value), hurlPlaceholder)) != nil {
		return `""`
	}
	return strings.TrimSpace(out.String())
}

func hurlCaptureLines(source string, left *flagSet) ([]string, []string) {
	var rules []extractor
	if source == "" || json.Unmarshal([]byte(source), &rules) != nil {
		return nil, nil
	}
	var lines, skipped []string
	for _, rule := range rules {
		if !rule.Enabled {
			continue
		}
		if !hurlCaptureName.MatchString(rule.Name) {
			left.flagUnique(locales.ImporterExportKeysLeft, rule.Name)
			continue
		}
		var query string
		switch {
		case rule.Source == sourceBody && strings.HasPrefix(rule.Expression, hurlJSONRoot):
			query = "jsonpath " + hurlQuotedArg(rule.Expression)
		case rule.Source == sourceHeader && rule.Expression != "":
			query = "header " + hurlQuotedArg(rule.Expression)
		case rule.Source == sourceCookie && rule.Expression != "":
			query = "cookie " + hurlQuotedArg(rule.Expression)
		case rule.Source == sourceStatus:
			query = "status"
		default:
			left.flagUnique(locales.ImporterExportKeysLeft, rule.Name)
			skipped = append(skipped, fmt.Sprintf(hurlNoteCapture, rule.Name))
			continue
		}
		lines = append(lines, rule.Name+": "+query)
	}
	return lines, skipped
}
