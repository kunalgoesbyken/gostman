package importer

import (
	"encoding/json"
	"encoding/xml"
	"fmt"
	"strconv"
	"strings"
	"unicode"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/jsonvalue"
	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/redact"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	userinfoField      = "password"
	userinfoSeparator  = ":"
	secretsEnvironment = "Secrets"
	collectionOwner    = "Collection"
)

func isPlaceholder(value string) bool {
	trimmed := strings.TrimSpace(value)
	literal := strings.TrimSpace(mapPlaceholders(trimmed, func(string) string { return "" }))
	return literal != trimmed && isSchemeWord(literal) && len(engine.FallbackTexts(trimmed)) == 0
}

func isSchemeWord(text string) bool {
	for _, r := range text {
		if !unicode.IsLetter(r) {
			return false
		}
	}
	return true
}

type redactor struct {
	used    map[string]bool
	byValue map[[2]string]string
	names   []string
	blanked []string
	owner   string
}

func newRedactor(collection workspace.Collection) *redactor {
	r := &redactor{used: map[string]bool{}, byValue: map[[2]string]string{}}
	for _, source := range collectionVariableSources(collection) {
		var values map[string]any
		_ = json.Unmarshal([]byte(source), &values)
		for name := range values {
			r.used[strings.ToUpper(name)] = true
		}
	}
	return r
}

func collectionVariableSources(collection workspace.Collection) []string {
	sources := []string{collection.Variables}
	for _, environment := range collection.Environments {
		sources = append(sources, environment.Variables)
	}
	for _, folder := range collection.Folders {
		sources = append(sources, folder.Variables)
	}
	return sources
}

func constantName(parts ...string) string {
	var out strings.Builder
	for _, r := range strings.ToUpper(strings.Join(parts, "_")) {
		switch {
		case unicode.IsLetter(r) || unicode.IsDigit(r):
			out.WriteRune(r)
		case out.Len() > 0 && !strings.HasSuffix(out.String(), "_"):
			out.WriteRune('_')
		}
	}
	name := strings.TrimSuffix(out.String(), "_")
	if name == "" || unicode.IsDigit([]rune(name)[0]) {
		return "_" + name
	}
	return name
}

func (r *redactor) freeName(field string) string {
	if name := constantName(field); !r.used[name] {
		return name
	}
	base := constantName(r.owner, field)
	name := base
	for attempt := 2; r.used[name]; attempt++ {
		name = fmt.Sprintf("%s_%d", base, attempt)
	}
	return name
}

func (r *redactor) placeholder(field, value string) string {
	key := [2]string{constantName(field), value}
	name, seen := r.byValue[key]
	if !seen {
		name = r.freeName(field)
		r.used[name] = true
		r.byValue[key] = name
		r.names = append(r.names, name)
	}
	return variableOpen + name + variableClose
}

func (r *redactor) value(field, value string) string {
	if value == "" || isPlaceholder(value) {
		return value
	}
	return r.placeholder(field, value)
}

func RedactSecrets(collection workspace.Collection) (workspace.Collection, []string, []string) {
	r := newRedactor(collection)
	redacted := collection
	redacted.Requests = make([]workspace.Request, len(collection.Requests))
	for index, request := range collection.Requests {
		r.owner = request.Name
		redacted.Requests[index] = r.request(request)
	}
	redacted.Folders = make([]workspace.Folder, len(collection.Folders))
	for index, folder := range collection.Folders {
		r.owner = folder.Name
		folder.Settings = r.settings(folder.Settings)
		folder.Variables = r.clear(folder.Variables)
		folder.CollectionVariables = r.clear(folder.CollectionVariables)
		redacted.Folders[index] = folder
	}
	r.owner = collectionOwner
	redacted.Settings = r.settings(collection.Settings)
	redacted.Environments = r.environments(collection.Environments)
	redacted.Variables = r.clear(collection.Variables)
	return redacted, r.names, r.blanked
}

func literalCredentialNames(collection workspace.Collection) []string {
	_, names, _ := RedactSecrets(collection)
	for _, source := range collectionVariableSources(collection) {
		var values map[string]any
		if json.Unmarshal([]byte(source), &values) != nil {
			continue
		}
		for _, name := range jsonvalue.SortedKeys(values) {
			if literal, isText := values[name].(string); isText && literal != "" && !isPlaceholder(literal) && redact.IsSecretVariable(name, literal) {
				names = appendUnique(names, constantName(name))
			}
		}
	}
	return names
}

func (c *collector) noteLiteralCredentials() {
	collection, err := c.Result.Collection()
	if err != nil {
		return
	}
	if names := literalCredentialNames(collection); len(names) > 0 {
		c.lead(locales.New(locales.ImporterLiteralCredentials, locales.Params{"names": listNames(names), "count": len(names)}))
	}
}

func (r *redactor) settings(settings workspace.Settings) workspace.Settings {
	settings.Auth = r.auth(settings.Auth)
	settings.Headers = r.rows(settings.Headers)
	return settings
}

func (r *redactor) request(request workspace.Request) workspace.Request {
	request.Auth = r.auth(request.Auth)
	request.Headers = r.rows(request.Headers)
	request.QueryParams = r.rows(request.QueryParams)
	request.Vars = r.rows(request.Vars)
	request.URL = r.query(r.userinfo(request.URL))
	switch request.BodyType {
	case engine.BodyForm, engine.BodyMultipart:
		request.Body = r.rows(request.Body)
	case engine.BodyJSON:
		request.Body = r.json(request.Body)
	case engine.BodyXML, engine.BodySOAP:
		request.Body = r.xml(request.Body)
	}
	request.GraphqlVariables = r.json(request.GraphqlVariables)
	request.Examples = r.examples(request.Examples)
	return request
}

const heldMark = "\ue000"

func decodeJSON(source string) (any, error) {
	var document any
	decoder := json.NewDecoder(strings.NewReader(source))
	decoder.UseNumber()
	err := decoder.Decode(&document)
	return document, err
}

func quotePlaceholders(source string) (string, *strings.Replacer) {
	var quoted strings.Builder
	var restored []string
	inString := false
	for at := 0; at < len(source); {
		size := 1
		switch {
		case inString && source[at] == '\\' && at+1 < len(source):
			size = 2
		case source[at] == '"':
			inString = !inString
		case !inString && strings.HasPrefix(source[at:], variableOpen):
			if inner, _, closed := strings.Cut(source[at:], variableClose); closed {
				held := inner + variableClose
				mark := `"` + heldMark + strconv.Itoa(len(restored)/2) + heldMark + `"`
				restored = append(restored, mark, held)
				quoted.WriteString(mark)
				at += len(held)
				continue
			}
		}
		quoted.WriteString(source[at : at+size])
		at += size
	}
	return quoted.String(), strings.NewReplacer(restored...)
}

func (r *redactor) unlessHeld(field, value string) string {
	if strings.HasPrefix(value, heldMark) {
		return value
	}
	return r.value(field, value)
}

func (r *redactor) json(source string) string {
	placeholders := strings.NewReplacer()
	document, err := decodeJSON(source)
	if err != nil {
		var quoted string
		quoted, placeholders = quotePlaceholders(engine.StripJSONComments(source))
		document, err = decodeJSON(quoted)
	}
	if err != nil {
		return source
	}
	if !redact.MapSensitive(document, r.unlessHeld) {
		return source
	}
	encoded, err := json.Marshal(document)
	if err != nil {
		return source
	}
	return placeholders.Replace(string(encoded))
}

func (r *redactor) xml(source string) string {
	decoder := xml.NewDecoder(strings.NewReader(source))
	decoder.Strict = false
	var rewritten strings.Builder
	var open []string
	copied := 0
	for {
		start := int(decoder.InputOffset())
		token, err := decoder.RawToken()
		if err != nil {
			break
		}
		end := int(decoder.InputOffset())
		switch token := token.(type) {
		case xml.StartElement:
			open = append(open, token.Name.Local)
		case xml.EndElement:
			if len(open) > 0 {
				open = open[:len(open)-1]
			}
		case xml.CharData:
			text := strings.TrimSpace(string(token))
			if len(open) == 0 || text == "" {
				continue
			}
			name := open[len(open)-1]
			member := map[string]any{name: text}
			if !redact.MapSensitive(member, r.value) || member[name] == text {
				continue
			}
			rewritten.WriteString(source[copied:start])
			rewritten.WriteString(member[name].(string))
			copied = end
		}
	}
	if copied == 0 {
		return source
	}
	return rewritten.String() + source[copied:]
}

func (r *redactor) examples(source string) string {
	document, err := decodeJSON(source)
	list, isList := document.([]any)
	if err != nil || !isList {
		return source
	}
	changed := false
	for _, entry := range list {
		example, isExample := entry.(map[string]any)
		if !isExample {
			continue
		}
		for _, header := range jsonvalue.AsList(example["headers"]) {
			fields := jsonvalue.AsMap(header)
			name, value := jsonvalue.AsString(fields["key"]), jsonvalue.AsString(fields["value"])
			if !redact.IsSensitiveName(name) {
				continue
			}
			if redacted := r.value(name, value); redacted != value {
				fields["value"], changed = redacted, true
			}
		}
		if body := jsonvalue.AsString(example["body"]); body != "" {
			if redacted := r.json(body); redacted != body {
				example["body"], changed = redacted, true
			}
		}
	}
	if !changed {
		return source
	}
	encoded, err := json.Marshal(list)
	if err != nil {
		return source
	}
	return string(encoded)
}

func (r *redactor) userinfo(address string) string {
	head, userinfo, tail, found := splitUserinfo(address)
	if !found {
		return address
	}
	user, password, hasPassword := strings.Cut(userinfo, userinfoSeparator)
	if !hasPassword {
		return head + r.value(userinfoField, user) + userinfoMark + tail
	}
	return head + user + userinfoSeparator + r.value(userinfoField, password) + userinfoMark + tail
}

func (r *redactor) auth(auth engine.Auth) engine.Auth {
	auth.OAuth2 = auth.OAuth2.WithoutTokens()
	for _, secret := range auth.Secrets() {
		*secret.Value = r.value(secret.Placeholder, *secret.Value)
	}
	auth.OAuth2 = auth.OAuth2.MapSecretParams(r.value)
	return auth
}

func (r *redactor) rows(source string) string {
	rows := readRows(source)
	if len(rows) == 0 {
		return source
	}
	for index, candidate := range rows {
		if redact.IsSensitiveName(candidate.Key) {
			rows[index].Value = r.value(candidate.Key, candidate.Value)
		}
	}
	return jsonList(rows)
}

func (r *redactor) query(address string) string {
	base, query, found := strings.Cut(address, "?")
	if !found {
		return address
	}
	query, fragment, hasFragment := strings.Cut(query, "#")
	pairs := strings.Split(query, "&")
	for index, pair := range pairs {
		name, value, hasValue := strings.Cut(pair, "=")
		if hasValue && redact.IsSensitiveName(name) {
			pairs[index] = name + "=" + r.value(name, value)
		}
	}
	result := base + "?" + strings.Join(pairs, "&")
	if hasFragment {
		result += "#" + fragment
	}
	return result
}

func (r *redactor) environments(environments []workspace.Environment) []workspace.Environment {
	cleared := make([]workspace.Environment, len(environments))
	for index, environment := range environments {
		environment.Variables = r.clear(environment.Variables)
		cleared[index] = r.withPlaceholders(environment)
	}
	if len(environments) == 0 && len(r.names) > 0 {
		cleared = append(cleared, r.withPlaceholders(workspace.Environment{Id: newID(), Name: secretsEnvironment, Variables: "{}"}))
	}
	return cleared
}

func (r *redactor) withPlaceholders(environment workspace.Environment) workspace.Environment {
	values := map[string]string{}
	_ = json.Unmarshal([]byte(environment.Variables), &values)
	for _, name := range r.names {
		if _, present := values[name]; !present {
			values[name] = ""
		}
	}
	environment.Variables = objectJSON(values)
	return environment
}

func (r *redactor) clear(source string) string {
	var values map[string]any
	if strings.TrimSpace(source) == "" || json.Unmarshal([]byte(source), &values) != nil {
		return source
	}
	changed := false
	for _, name := range jsonvalue.SortedKeys(values) {
		if text, isText := values[name].(string); isText && text != "" && redact.IsSecretVariable(name, text) {
			values[name], changed = "", true
			r.blanked = appendUnique(r.blanked, name)
		}
	}
	if !changed {
		return source
	}
	encoded, err := json.Marshal(values)
	if err != nil {
		return source
	}
	return string(encoded)
}
