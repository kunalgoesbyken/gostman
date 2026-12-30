package importer

import (
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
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
	usernameField      = "USERNAME"
	userinfoSeparator  = ":"
	secretsEnvironment = "Secrets"
	collectionOwner    = "Collection"
)

func isPlaceholder(value string) bool {
	trimmed := strings.TrimSpace(value)
	literal := mapPlaceholders(trimmed, func(string) string { return "" })
	lead, _, found := strings.Cut(trimmed, variableOpen)
	if !found || literal == trimmed || len(engine.FallbackTexts(trimmed)) > 0 || strings.TrimSpace(literal[len(lead):]) != "" {
		return false
	}
	scheme := strings.TrimRightFunc(lead, unicode.IsSpace)
	return lead == "" || (scheme != lead && redact.IsCredentialScheme(scheme))
}

type redactor struct {
	used      map[string]bool
	byValue   map[[2]string]string
	names     []string
	blanked   []string
	unchecked []string
	owner     string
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

func RedactSecrets(collection workspace.Collection) (workspace.Collection, []string, []locales.Message) {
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
		folder.Variables = r.clear(folder.Variables, folder.CollectionVariablesMeta)
		folder.CollectionVariables = r.clear(folder.CollectionVariables, folder.CollectionVariablesMeta)
		redacted.Folders[index] = folder
	}
	r.owner = collectionOwner
	redacted.Settings = r.settings(collection.Settings)
	redacted.Environments = r.environments(collection.Environments)
	redacted.Variables = r.clear(collection.Variables, collection.VariablesMeta)
	return redacted, r.names, WithheldMessages(r.names, r.blanked, r.unchecked)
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
	settings.Headers = r.rows(settings.Headers, secretHeader)
	return settings
}

func (r *redactor) request(request workspace.Request) workspace.Request {
	request.Auth = r.auth(request.Auth)
	request.Headers = r.rows(request.Headers, secretHeader)
	request.QueryParams = r.rows(request.QueryParams, redact.IsSensitiveName)
	request.Vars = r.rows(request.Vars, redact.IsSensitiveName)
	request.URL = r.query(r.userinfo(request.URL))
	request = r.body(request)
	request.GraphqlVariables = r.text(request.GraphqlVariables, shapeJSON)
	request.Examples = r.examples(request.Examples)
	return request
}

const heldMark = "\ue000"

func decodeJSON(source string) (any, error) {
	var document any
	decoder := json.NewDecoder(strings.NewReader(source))
	decoder.UseNumber()
	err := decoder.Decode(&document)
	if _, more := decoder.Token(); err == nil && !errors.Is(more, io.EOF) {
		err = errors.New("unexpected text after the JSON value")
	}
	return document, err
}

func quotePlaceholders(source string) (string, *strings.Replacer) {
	var quoted strings.Builder
	var restored []string
	inString := false
	spans := engine.PlaceholderSpans(source)
	for at := 0; at < len(source); {
		size := 1
		for len(spans) > 0 && spans[0][0] < at {
			spans = spans[1:]
		}
		switch {
		case inString && source[at] == '\\' && at+1 < len(source):
			size = 2
		case source[at] == '"':
			inString = !inString
		case !inString && len(spans) > 0 && spans[0][0] == at:
			held := source[at:spans[0][1]]
			mark := `"` + heldMark + strconv.Itoa(len(restored)/2) + heldMark + `"`
			restored = append(restored, mark, held)
			quoted.WriteString(mark)
			at += len(held)
			continue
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

func (r *redactor) json(source string) (string, bool) {
	if strings.TrimSpace(source) == "" {
		return source, true
	}
	placeholders := strings.NewReplacer()
	document, err := decodeJSON(source)
	if err != nil {
		var quoted string
		quoted, placeholders = quotePlaceholders(engine.StripJSONComments(source))
		document, err = decodeJSON(quoted)
	}
	if err != nil {
		return source, false
	}
	if !redact.MapSensitive(document, r.unlessHeld) {
		return source, true
	}
	encoded, err := json.Marshal(document)
	if err != nil {
		return source, false
	}
	return placeholders.Replace(string(encoded)), true
}

func (r *redactor) hidden(name, text string) (string, bool) {
	member := map[string]any{name: text}
	if !redact.MapSensitive(member, r.value) || member[name] == text {
		return text, false
	}
	return member[name].(string), true
}

func (r *redactor) xml(source string) (string, bool) {
	if !strings.HasPrefix(strings.TrimSpace(source), xmlTagOpen) {
		return source, false
	}
	decoder := xml.NewDecoder(strings.NewReader(source))
	decoder.Strict = false
	var rewritten strings.Builder
	var open []string
	copied := 0
	complete := false
	replace := func(start, end int, text string) {
		rewritten.WriteString(source[copied:start])
		rewritten.WriteString(text)
		copied = end
	}
	for {
		start := int(decoder.InputOffset())
		token, err := decoder.RawToken()
		if err != nil {
			complete = errors.Is(err, io.EOF)
			break
		}
		end := int(decoder.InputOffset())
		switch token := token.(type) {
		case xml.StartElement:
			open = append(open, token.Name.Local)
			tag := source[start:end]
			if edited := r.attributes(tag); edited != tag {
				replace(start, end, edited)
			}
		case xml.EndElement:
			if len(open) > 0 {
				open = open[:len(open)-1]
			}
		case xml.Comment:
			if inner, _ := r.xml(string(token)); inner != string(token) {
				replace(start, end, xmlCommentOpen+inner+xmlCommentClose)
			}
		case xml.CharData:
			text := strings.TrimSpace(string(token))
			if len(open) == 0 || text == "" {
				continue
			}
			if hidden, isHidden := r.hidden(open[len(open)-1], text); isHidden {
				replace(start, end, hidden)
			}
		}
	}
	if copied == 0 {
		return source, complete
	}
	return rewritten.String() + source[copied:], complete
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
			if !secretHeader(name) {
				continue
			}
			if redacted := r.value(name, value); redacted != value {
				fields["value"], changed = redacted, true
			}
		}
		if body := jsonvalue.AsString(example["body"]); body != "" && jsonvalue.AsString(example["bodyEncoding"]) != engine.EncodingBase64 {
			if redacted := r.text(body, shapeOfMedia(jsonvalue.AsString(example["contentType"]))); redacted != body {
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

func namesCredential(auth engine.Auth) bool {
	switch auth.Type {
	case engine.AuthBasic, engine.AuthDigest, engine.AuthNTLM:
		return auth.Username != "" && (auth.Password == "" || redact.HasCredentialPrefix(auth.Username))
	}
	return false
}

func (r *redactor) auth(auth engine.Auth) engine.Auth {
	if namesCredential(auth) {
		auth.Username = r.value(usernameField, auth.Username)
	}
	auth.OAuth2 = auth.OAuth2.WithoutTokens()
	for _, secret := range auth.Secrets() {
		*secret.Value = r.value(secret.Placeholder, *secret.Value)
	}
	auth.OAuth2 = auth.OAuth2.MapSecretParams(r.value)
	return auth
}

func secretHeader(name string) bool {
	return redact.IsSecretHeader(name, false)
}

func (r *redactor) rows(source string, isSecret func(string) bool) string {
	rows := readRows(source)
	if len(rows) == 0 {
		return source
	}
	for index, candidate := range rows {
		if isSecret(candidate.Key) {
			rows[index].Value = r.value(candidate.Key, candidate.Value)
		}
	}
	return jsonList(rows)
}

func (r *redactor) pairs(query string) string {
	pairs := strings.Split(query, pairJoin)
	for index, pair := range pairs {
		name, value, hasValue := strings.Cut(pair, pairAssign)
		if hasValue && redact.IsSensitiveName(name) {
			pairs[index] = name + pairAssign + r.value(name, value)
		}
	}
	return strings.Join(pairs, pairJoin)
}

func (r *redactor) query(address string) string {
	base, query, found := strings.Cut(address, "?")
	if !found {
		return address
	}
	query, fragment, hasFragment := strings.Cut(query, "#")
	result := base + "?" + r.pairs(query)
	if hasFragment {
		result += "#" + fragment
	}
	return result
}

func (r *redactor) environments(environments []workspace.Environment) []workspace.Environment {
	cleared := make([]workspace.Environment, len(environments))
	for index, environment := range environments {
		environment.Variables = r.clear(environment.Variables, environment.Meta)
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

func (r *redactor) clear(source, meta string) string {
	document, err := decodeJSON(source)
	values, isObject := document.(map[string]any)
	if strings.TrimSpace(source) == "" || err != nil || !isObject {
		return source
	}
	marked, unreadable := markedSecretNames(source, meta)
	changed := false
	for _, name := range jsonvalue.SortedKeys(values) {
		if isSecretValue(name, values[name], unreadable || marked[name]) {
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

func markedSecretNames(variables, meta string) (map[string]bool, bool) {
	_, removed, err := workspace.WithoutSecretVariables(variables, meta)
	marked := make(map[string]bool, len(removed))
	for _, name := range removed {
		marked[name] = true
	}
	return marked, err != nil
}

func isSecretValue(name string, value any, marked bool) bool {
	text, isText := value.(string)
	if marked {
		return value != nil && (!isText || (text != "" && !isPlaceholder(text)))
	}
	return isText && text != "" && redact.IsSecretVariable(name, text)
}
