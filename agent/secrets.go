package agent

import (
	"encoding/base64"
	"encoding/json"
	"encoding/xml"
	"net/url"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/jsonvalue"
	"github.com/kunalgoesbyken/gostman/redact"
	"github.com/kunalgoesbyken/gostman/runner"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	hiddenPrefix   = "redacted:"
	headerPrefix   = hiddenPrefix + "header."
	cookiePrefix   = hiddenPrefix + "cookie."
	awsIssuedLabel = hiddenPrefix + "aws.profile"
	paramPrefix    = hiddenPrefix + "oauth.param."
	queryPrefix    = hiddenPrefix + "query."
	bodyPrefix     = hiddenPrefix + "body."
	userinfoLabel  = hiddenPrefix + "url.userinfo"
	schemeDivider  = " "
	basicScheme    = "basic"
	pairDivider    = ":"
	cookieDivider  = ";"
	cookieHeader   = "cookie"
	queryStart     = "?"
	fragmentStart  = "#"
	rowName        = "key"
	rowValue       = "value"
	rowType        = "type"
	rowSecret      = "secret"
	rowEnabled     = "enabled"
)

func headerLabel(name string) string {
	return headerPrefix + strings.ToLower(strings.TrimSpace(name))
}

func hasPlaceholder(text string) bool {
	return len(engine.PlaceholderSpans(text)) > 0
}

func secretLabel(secret engine.AuthSecret) string {
	return hiddenPrefix + secret.Agent
}

func isLiteral(value string) bool {
	return value != "" && (!hasPlaceholder(value) || len(engine.FallbackTexts(value)) > 0)
}

func headerList(raw string) []engine.HeaderEntry {
	var rows []engine.HeaderEntry
	if json.Unmarshal([]byte(raw), &rows) != nil {
		return nil
	}
	return rows
}

type headerPair [2]string

func pairOf(entry engine.HeaderEntry) headerPair {
	return headerPair{strings.ToLower(strings.TrimSpace(entry.Key)), entry.Value}
}

func plainPairs(raw string) map[headerPair]bool {
	var rows []map[string]any
	plain := map[headerPair]bool{}
	if json.Unmarshal([]byte(raw), &rows) != nil {
		return plain
	}
	for _, row := range rows {
		key, _ := row[rowName].(string)
		value, _ := row[rowValue].(string)
		if row[rowSecret] == false && row[rowEnabled] != false {
			plain[pairOf(engine.HeaderEntry{Key: key, Value: value})] = true
		}
	}
	return plain
}

func literalCredential(headers []engine.HeaderEntry) (string, bool) {
	for _, header := range headers {
		if redact.IsCredentialHeader(header.Key) && isLiteral(header.Value) {
			return header.Key, true
		}
	}
	return "", false
}

func paramLabel(name string) string {
	return paramPrefix + strings.ToLower(strings.TrimSpace(name))
}

func maskAuth(auth engine.Auth) engine.Auth {
	for _, secret := range auth.Secrets() {
		if isLiteral(*secret.Value) {
			*secret.Value = redact.Marker(secretLabel(secret))
		}
	}
	auth.OAuth2 = auth.OAuth2.MapSecretParams(func(name, value string) string {
		if isLiteral(value) {
			return redact.Marker(paramLabel(name))
		}
		return value
	})
	return auth
}

func variableNames(environment runner.Environment) []string {
	values, _ := runner.EnvironmentValues(environment)
	return jsonvalue.SortedKeys(values)
}

func (c *Client) learnResolved(label, value string) {
	if hasPlaceholder(value) {
		return
	}
	c.guard.LearnSecret(label, value)
}

func (c *Client) learnAll(values map[string]string) {
	for name, value := range engine.FillVariables(values) {
		c.learnVariable(name, value)
	}
}

func (c *Client) learnVariable(name, value string) {
	if c.isSecretName(name) {
		c.learnResolved(name, value)
		return
	}
	c.guard.Learn(name, value)
}

func (c *Client) MarkSecret(names map[string]bool) {
	for name, secret := range names {
		if secret {
			c.secrets.Store(name, true)
		}
	}
}

func (c *Client) isSecretName(name string) bool {
	_, marked := c.secrets.Load(name)
	return marked || redact.IsSensitiveName(name)
}

func (c *Client) IsSecret(name string) bool {
	return c.isSecretName(name)
}

func SecretMarks(stored runner.Collection) map[string]bool {
	marks := map[string]bool{}
	note := func(marked map[string]bool) {
		for name, secret := range marked {
			if secret {
				marks[name] = true
			}
		}
	}
	for _, environment := range stored.Environments {
		marked, _ := markedSecret(environment.Meta)
		note(marked)
	}
	note(workspace.SecretNames(stored.VariablesMeta))
	for _, folder := range stored.Folders {
		note(workspace.SecretNames(folder.CollectionVariablesMeta))
	}
	return marks
}

func (c *Client) markSecrets(stored runner.Collection) {
	c.MarkSecret(SecretMarks(stored))
}

func (c *Client) learnEnvironment(environment runner.Environment) {
	values, _ := runner.EnvironmentValues(environment)
	c.learnAll(values)
}

func credentialOf(value string) string {
	_, credential, found := strings.Cut(strings.TrimSpace(value), schemeDivider)
	if !found {
		return value
	}
	return credential
}

func (c *Client) learnBasicPair(label, value string) {
	scheme, credential, found := strings.Cut(strings.TrimSpace(value), schemeDivider)
	if !found || !strings.EqualFold(scheme, basicScheme) {
		return
	}
	decoded, err := base64.StdEncoding.DecodeString(strings.TrimSpace(credential))
	if err != nil {
		decoded, err = base64.RawStdEncoding.DecodeString(strings.TrimSpace(credential))
	}
	if err != nil {
		return
	}
	user, password, _ := strings.Cut(string(decoded), pairDivider)
	c.learnResolved(label, string(decoded))
	c.learnResolved(label, password)
	if password == "" {
		c.learnResolved(label, user)
	}
}

func (c *Client) learnCookiePairs(header string) {
	for _, pair := range strings.Split(header, cookieDivider) {
		name, value, _ := strings.Cut(strings.TrimSpace(pair), "=")
		c.learnResolved(cookiePrefix+name, value)
	}
}

func (c *Client) learnHeader(header engine.HeaderEntry, plain map[string]bool) {
	name := strings.ToLower(strings.TrimSpace(header.Key))
	switch {
	case name == cookieHeader:
		c.learnCookiePairs(header.Value)
	case redact.IsCredentialHeader(name):
		c.learnResolved(headerLabel(name), credentialOf(header.Value))
		c.learnBasicPair(headerLabel(name), header.Value)
	case redact.IsSecretHeader(name, plain[name]):
		c.learnResolved(headerLabel(name), header.Value)
	}
}

func isRowBody(bodyType string) bool {
	return bodyType == engine.BodyForm || bodyType == engine.BodyMultipart
}

func namedValues(document any) any {
	rows, isList := document.([]any)
	if !isList {
		return document
	}
	named := make([]any, 0, len(rows))
	for _, member := range rows {
		row, isRow := member.(map[string]any)
		name, hasName := row[rowName].(string)
		if isRow && hasName && row[rowType] != engine.PartTypeFile {
			named = append(named, map[string]any{name: row[rowValue]})
		}
	}
	return named
}

func (c *Client) learnBody(bodyType, body, variables string) {
	expansion, err := engine.NewExpansion(variables)
	if err != nil {
		return
	}
	text := expansion.Text(body)
	var document any
	if json.Unmarshal([]byte(text), &document) != nil {
		c.learnMarkup(text)
		c.learnForm(text)
		return
	}
	mapSensitive := redact.MapSensitive
	if isRowBody(bodyType) {
		document = namedValues(document)
		mapSensitive = redact.MapSensitiveNames
	}
	mapSensitive(document, c.learnBodyMember)
}

func (c *Client) learnBodyMember(name, value string) string {
	c.learnResolved(bodyPrefix+name, value)
	return value
}

func (c *Client) learnMember(name, value string) {
	redact.MapSensitive(map[string]any{name: value}, c.learnBodyMember)
}

func (c *Client) learnMarkup(text string) {
	decoder := xml.NewDecoder(strings.NewReader(text))
	var element string
	for {
		token, err := decoder.Token()
		if err != nil {
			return
		}
		switch node := token.(type) {
		case xml.StartElement:
			element = node.Name.Local
		case xml.EndElement:
			element = ""
		case xml.CharData:
			c.learnMember(element, strings.TrimSpace(string(node)))
		}
	}
}

func (c *Client) learnForm(text string) {
	fields, _ := url.ParseQuery(text)
	for name, values := range fields {
		for _, value := range values {
			c.learnMember(name, value)
		}
	}
}

func (c *Client) learnAddress(address, variables string) {
	expansion, err := engine.NewExpansion(variables)
	if err != nil {
		return
	}
	expanded := expansion.Text(address)
	c.learnUserinfo(expanded)
	c.learnQuery(expanded)
}

func (c *Client) learnUserinfo(address string) {
	parsed, err := url.Parse(address)
	if err != nil || parsed.User == nil {
		return
	}
	password, hasPassword := parsed.User.Password()
	if !hasPassword || password == "" {
		password = parsed.User.Username()
	}
	c.learnResolved(userinfoLabel, password)
}

func (c *Client) learnQuery(address string) {
	_, query, found := strings.Cut(address, queryStart)
	if !found {
		return
	}
	query, _, _ = strings.Cut(query, fragmentStart)
	parsed, _ := url.ParseQuery(query)
	for name, values := range parsed {
		if !redact.IsSensitiveName(name) {
			continue
		}
		for _, value := range values {
			c.learnResolved(queryPrefix+name, value)
		}
	}
}

func (c *Client) learnCredentials(headers string, auth engine.Auth, variables string) {
	expansion, err := engine.NewExpansion(variables)
	if err != nil {
		return
	}
	for _, secret := range auth.Secrets() {
		c.learnResolved(secretLabel(secret), expansion.Text(*secret.Value))
	}
	auth.OAuth2.MapSecretParams(func(name, value string) string {
		c.learnResolved(paramLabel(name), expansion.Text(value))
		return value
	})
	sent, err := expansion.Headers(headers, auth)
	if err != nil {
		return
	}
	plain := expansion.PlainHeaders(headers)
	for _, header := range sent {
		c.learnHeader(header, plain)
	}
}

func (c *Client) witness(sent engine.Request) {
	c.learnCredentials(sent.Headers, sent.Auth, sent.Variables)
	c.learnAddress(sent.URL, sent.Variables)
	c.learnBody(sent.BodyType, sent.Body, sent.Variables)
}

func (c *Client) Study(stored runner.Collection) error {
	var err error
	c.guard.Keep(func() { err = c.study(stored) })
	return err
}

func (c *Client) study(stored runner.Collection) error {
	c.markSecrets(stored)
	for _, environment := range stored.Environments {
		c.learnEnvironment(environment)
	}
	c.learnEnvironment(runner.Environment{Variables: stored.Variables})
	c.learnCredentials(stored.Settings.Headers, stored.Settings.Auth, stored.Variables)
	for _, folder := range stored.Folders {
		c.learnEnvironment(runner.Environment{Variables: folder.Variables})
		c.learnEnvironment(runner.Environment{Variables: folder.CollectionVariables})
		c.learnCredentials(folder.Headers, folder.Auth, folder.Variables)
	}
	listed, err := c.catalog.Catalog(stored, "")
	if err != nil {
		return err
	}
	for _, entry := range listed {
		c.learnAll(entry.Request.OwnVariables())
		c.learnCredentials(entry.Request.Headers, entry.Request.Auth, "")
		c.learnAddress(entry.Request.URL, "")
		c.learnBody(entry.Request.BodyType, entry.Request.Body, "")
	}
	return nil
}

func (c *Client) absorb() {
	c.guard.NextRound()
	c.learnCookies()
	c.learnAll(c.session.Variables())
	c.absorbRest()
}

func (c *Client) learnCookies() {
	for _, cookie := range c.session.Cookies() {
		c.guard.Learn(cookiePrefix+cookie.Name, cookie.Value)
	}
}

func (c *Client) absorbShared() {
	c.learnCookies()
	c.absorbRest()
}

func (c *Client) absorbRest() {
	c.learnAll(c.session.Observed())
	for name, value := range c.session.Resolved() {
		c.learnResolved(name, value)
	}
	for _, token := range c.session.Tokens() {
		for _, secret := range token.Secrets() {
			c.learnResolved(secretLabel(secret), *secret.Value)
		}
	}
	if profiles := c.policy.AWSProfiles; profiles != nil {
		for _, value := range profiles.Issued() {
			c.learnResolved(awsIssuedLabel, value)
		}
	}
}

func maskHeaders(headers []engine.HeaderEntry, isHidden func(string) bool) []engine.HeaderEntry {
	masked := make([]engine.HeaderEntry, 0, len(headers))
	for _, header := range headers {
		if redact.IsCredentialHeader(header.Key) && isHidden(header.Value) {
			header.Value = redact.Marker(headerLabel(header.Key))
		}
		masked = append(masked, header)
	}
	return masked
}

func always(string) bool {
	return true
}
