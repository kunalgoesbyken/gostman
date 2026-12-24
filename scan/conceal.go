package scan

import (
	"bytes"
	"encoding/json"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/redact"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	rowNameKey    = "key"
	rowAltName    = "name"
	rowValueKey   = "value"
	lineKeyChars  = " \t+-\"'"
	lineValueTrim = " \t\"'"
)

func hiddenValue(value string) string {
	return redact.Masked + " (" + fingerprint(value) + ")"
}

func isSchemeBeforeReference(value string) bool {
	pieces := strings.Fields(withoutReferences(value))
	if len(pieces) == 0 {
		return true
	}
	return len(pieces) == 1 && hasReference(value) && strings.HasPrefix(strings.TrimSpace(value), pieces[0]+" ")
}

func hides(name, value string) bool {
	if strings.TrimSpace(value) == "" || isPlaceholder(value) {
		return false
	}
	if len(detect(value)) > 0 {
		return true
	}
	return redact.IsSensitiveName(name) && !isSchemeBeforeReference(value)
}

func concealTokens(text string) string {
	for _, hit := range detect(text) {
		text = strings.ReplaceAll(text, hit.value, hiddenValue(hit.value))
	}
	return text
}

func siblingName(object map[string]any) string {
	for _, key := range []string{rowNameKey, rowAltName} {
		if name, isText := object[key].(string); isText {
			return name
		}
	}
	return ""
}

func hiddenLeaves(node any, name string, forced map[string]bool, found map[string]bool) {
	switch value := node.(type) {
	case string:
		if hides(name, value) || (forced[name] && strings.TrimSpace(value) != "" && !isSchemeBeforeReference(value)) {
			found[value] = true
		}
	case []any:
		for _, item := range value {
			hiddenLeaves(item, name, forced, found)
		}
	case map[string]any:
		row := siblingName(value)
		_, hasValue := value[rowValueKey]
		isRow := row != "" && hasValue
		for key, item := range value {
			if isRow && (key == rowNameKey || key == rowAltName) {
				continue
			}
			label := key
			if isRow && key == rowValueKey {
				label = row
			}
			hiddenLeaves(item, label, forced, found)
		}
	}
}

type frame struct {
	isObject bool
	wantsKey bool
}

type textSpan struct {
	start int
	end   int
	value string
}

func openingQuote(text string, end int) int {
	for index := end - 2; index >= 0; index-- {
		if text[index] != '"' {
			continue
		}
		slashes := 0
		for before := index - 1; before >= 0 && text[before] == '\\'; before-- {
			slashes++
		}
		if slashes%2 == 0 {
			return index
		}
	}
	return -1
}

func valueSpans(text string, hidden map[string]bool) []textSpan {
	decoder := json.NewDecoder(strings.NewReader(text))
	var stack []frame
	var spans []textSpan
	consumed := func() {
		if len(stack) > 0 && stack[len(stack)-1].isObject {
			stack[len(stack)-1].wantsKey = true
		}
	}
	for {
		token, err := decoder.Token()
		if err != nil {
			return spans
		}
		switch value := token.(type) {
		case json.Delim:
			switch value {
			case '{':
				stack = append(stack, frame{isObject: true, wantsKey: true})
			case '[':
				stack = append(stack, frame{})
			default:
				stack = stack[:len(stack)-1]
				consumed()
			}
		case string:
			if len(stack) > 0 && stack[len(stack)-1].isObject && stack[len(stack)-1].wantsKey {
				stack[len(stack)-1].wantsKey = false
				continue
			}
			if end := int(decoder.InputOffset()); hidden[value] {
				if start := openingQuote(text, end); start >= 0 {
					spans = append(spans, textSpan{start, end, value})
				}
			}
			consumed()
		default:
			consumed()
		}
	}
}

func concealJSON(text string, forced map[string]bool) string {
	var decoded any
	if err := json.Unmarshal([]byte(text), &decoded); err != nil {
		return concealTokens(text)
	}
	hidden := map[string]bool{}
	hiddenLeaves(decoded, "", forced, hidden)
	var out strings.Builder
	last := 0
	for _, span := range valueSpans(text, hidden) {
		out.WriteString(text[last:span.start])
		out.Write(quoted(hiddenValue(span.value)))
		last = span.end
	}
	out.WriteString(text[last:])
	return concealTokens(out.String())
}

func quoted(text string) []byte {
	var out bytes.Buffer
	encoder := json.NewEncoder(&out)
	encoder.SetEscapeHTML(false)
	encoder.Encode(text)
	return bytes.TrimRight(out.Bytes(), "\n")
}

func concealUserinfo(base string) string {
	scheme, rest, found := strings.Cut(base, schemeMarker)
	if !found {
		return base
	}
	authority, path, _ := strings.Cut(rest, "/")
	separator := strings.LastIndex(authority, userSeparator)
	if separator < 0 {
		return base
	}
	user, password, hasPassword := strings.Cut(authority[:separator], passwordMarker)
	if hasPassword && hides("password", password) {
		authority = user + passwordMarker + hiddenValue(password) + authority[separator:]
	}
	if path == "" && !strings.HasSuffix(rest, "/") {
		return scheme + schemeMarker + authority
	}
	return scheme + schemeMarker + authority + "/" + path
}

func concealQuery(query string) string {
	parts := strings.Split(query, "&")
	for index, part := range parts {
		key, value, hasValue := strings.Cut(part, "=")
		decoded := unescape(value)
		if hasValue && hides(unescape(key), decoded) {
			parts[index] = key + "=" + hiddenValue(decoded)
		}
	}
	return concealTokens(strings.Join(parts, "&"))
}

func concealURL(target string) string {
	rest, fragment, hasFragment := strings.Cut(target, "#")
	base, query, hasQuery := strings.Cut(rest, "?")
	out := concealTokens(concealUserinfo(base))
	if hasQuery {
		out += "?" + concealQuery(query)
	}
	if hasFragment {
		out += "#" + concealTokens(fragment)
	}
	return out
}

func concealAuth(auth engine.Auth) engine.Auth {
	for _, secret := range auth.Secrets() {
		if hides(secret.Scan, *secret.Value) {
			*secret.Value = hiddenValue(*secret.Value)
		}
	}
	auth.OAuth2.Params = concealJSON(auth.OAuth2.Params, nil)
	return auth
}

func concealRequestOptions(options engine.Options) engine.Options {
	options.SocketIOAuth = concealJSON(options.SocketIOAuth, nil)
	return options
}

func concealSettings(settings workspace.Settings) workspace.Settings {
	settings.Headers = concealJSON(settings.Headers, nil)
	settings.Auth = concealAuth(settings.Auth)
	settings.PreScript = concealTokens(settings.PreScript)
	settings.PostScript = concealTokens(settings.PostScript)
	settings.Assertions = concealJSON(settings.Assertions, nil)
	settings.Description = concealTokens(settings.Description)
	settings.Notes = concealTokens(settings.Notes)
	return settings
}

func ConcealRequest(request workspace.Request) workspace.Request {
	request.URL = concealURL(request.URL)
	request.Headers = concealJSON(request.Headers, nil)
	request.QueryParams = concealJSON(request.QueryParams, nil)
	request.Vars = concealJSON(request.Vars, nil)
	request.Auth = concealAuth(request.Auth)
	request.Options = concealRequestOptions(request.Options)
	if request.BodyType != engine.BodyBinary {
		request.Body = concealJSON(request.Body, nil)
	}
	request.GraphqlQuery = concealTokens(request.GraphqlQuery)
	request.GraphqlVariables = concealJSON(request.GraphqlVariables, nil)
	request.GrpcMessage = concealJSON(request.GrpcMessage, nil)
	request.McpArguments = concealJSON(request.McpArguments, nil)
	request.SocketMessages = concealJSON(request.SocketMessages, nil)
	request.Extractors = concealJSON(request.Extractors, nil)
	request.Assertions = concealJSON(request.Assertions, nil)
	request.Examples = concealJSON(request.Examples, nil)
	request.PreScript = concealTokens(request.PreScript)
	request.PostScript = concealTokens(request.PostScript)
	request.Description = concealTokens(request.Description)
	request.Notes = concealTokens(request.Notes)
	return request
}

func ConcealFolder(folder workspace.Folder) workspace.Folder {
	folder.Settings = concealSettings(folder.Settings)
	folder.Variables = concealJSON(folder.Variables, workspace.SecretNames(folder.CollectionVariablesMeta))
	folder.CollectionVariables = concealJSON(folder.CollectionVariables, workspace.SecretNames(folder.CollectionVariablesMeta))
	return folder
}

func ConcealEnvironment(environment workspace.Environment) workspace.Environment {
	environment.Variables = concealJSON(environment.Variables, workspace.SecretNames(environment.Meta))
	return environment
}

func conceal(line, remembered string) (string, string) {
	index := strings.IndexAny(line, ":=")
	if index < 0 {
		return line, remembered
	}
	key := strings.Trim(line[:index], lineKeyChars)
	value := strings.Trim(line[index+1:], lineValueTrim)
	if key == rowNameKey || key == rowAltName {
		return line, value
	}
	name := key
	if key == rowValueKey && remembered != "" {
		name = remembered
	}
	if hides(name, value) {
		return line[:index+1] + " " + hiddenValue(value), remembered
	}
	return line, remembered
}

func ConcealText(text string) string {
	lines := strings.Split(text, "\n")
	remembered := ""
	for index, line := range lines {
		lines[index], remembered = conceal(line, remembered)
	}
	return concealTokens(strings.Join(lines, "\n"))
}
