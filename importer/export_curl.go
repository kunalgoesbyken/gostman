package importer

import (
	"cmp"
	"encoding/json"
	"fmt"
	"net/url"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/engine/fallback"
	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/redact"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const curlFormSyntax = `=@<;"`

const tokenCharacters = "!#$%&'*+-.^_`|~"

const curlHeaderLine = "#!/bin/sh\n"

type curlScript struct {
	redactor       *redactor
	includeSecrets bool
	variables      []string
	listed         map[string]bool
	left           *flagSet
}

func exportCurl(collection workspace.Collection, options Options, left *flagSet) ([]File, []string) {
	script := &curlScript{redactor: newRedactor(collection), includeSecrets: options.IncludeSecrets, listed: map[string]bool{}, left: left}
	var commands strings.Builder
	for _, request := range inheritedRequests(collection) {
		script.redactor.owner = request.Name
		commands.WriteString(script.command(request))
	}
	header := curlHeaderLine
	if len(script.variables) > 0 {
		header += "# Set these environment variables before running:\n# " + strings.Join(script.variables, "\n# ") + "\n"
	}
	return []File{{Name: "requests.sh", Text: header + "\n" + commands.String()}}, script.redactor.unchecked
}

func orderedRequests(collection workspace.Collection) []workspace.Request {
	tree := buildTree(collection)
	return collectRequests(tree, "", 0)
}

func inheritedRequests(collection workspace.Collection) []workspace.Request {
	inherited, _ := inheritedCollection(collection, withInherited)
	return orderedRequests(inherited)
}

func folderLayers(collection workspace.Collection) func(folderID string) []engine.Layer {
	byID := make(map[string]workspace.Folder, len(collection.Folders))
	for _, folder := range collection.Folders {
		byID[folder.Id] = folder
	}
	return func(folderID string) []engine.Layer {
		var chain []engine.Layer
		visited := map[string]bool{}
		for id := folderID; id != "" && !visited[id] && len(chain) < limits.MaxFolderDepth; {
			folder, found := byID[id]
			if !found {
				break
			}
			visited[id] = true
			chain = append(chain, folder.Settings.Layer())
			id = folder.ParentId
		}
		slices.Reverse(chain)
		return append([]engine.Layer{collection.Settings.Layer()}, chain...)
	}
}

func withInherited(request workspace.Request, layers []engine.Layer) workspace.Request {
	headers, auth, err := engine.Inherit(request.Headers, request.Auth, layers)
	request.Auth = auth
	request.Options.Proxy, _ = engine.InheritedProxy(request.Options.Proxy, layers)
	if err == nil {
		request.Headers = headers
	}
	return request
}

func collectRequests(tree exportTree, id string, depth int) []workspace.Request {
	var requests []workspace.Request
	for _, sibling := range tree.siblings[id] {
		switch {
		case sibling.Request != nil:
			requests = append(requests, *sibling.Request)
		case depth < limits.MaxFolderDepth:
			requests = append(requests, collectRequests(tree, sibling.Folder.Id, depth+1)...)
		}
	}
	return requests
}

func shellName(name string) string {
	var out strings.Builder
	for _, r := range name {
		if r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || r == '_' {
			out.WriteRune(r)
		} else {
			out.WriteRune('_')
		}
	}
	if resolved := out.String(); resolved != "" && (resolved[0] < '0' || resolved[0] > '9') {
		return resolved
	}
	return "_" + out.String()
}

func (s *curlScript) quote(value string) string {
	return shellQuote(value, s.list)
}

func (s *curlScript) list(name string) {
	if !s.listed[name] {
		s.listed[name] = true
		s.variables = append(s.variables, name)
	}
}

var doubleQuotedDefault = strings.NewReplacer(string(rune(0)), "", `\`, `\\`, `$`, `\$`, "`", "\\`", `"`, `\"`, "'", `$(printf \\047)`)

func shellQuote(value string, onVariable func(string)) string {
	var out strings.Builder
	walkPlaceholders(value, func(text string) { out.WriteString(singleQuoted(text)) }, func(_, raw string) {
		if variable, text, found := fallback.Split(raw); found {
			out.WriteString(`"${` + shellName(variable) + `-` + doubleQuotedDefault.Replace(text) + `}"`)
			return
		}
		name := shellName(raw)
		onVariable(name)
		out.WriteString(`"${` + name + `}"`)
	})
	if out.Len() == 0 {
		return "''"
	}
	return out.String()
}

func needsGlobOff(address string) bool {
	globbed := false
	walkPlaceholders(address, func(text string) { globbed = globbed || engine.CurlGlobs(text) }, func(string, string) {})
	return globbed
}

func singleQuoted(value string) string {
	value = strings.ReplaceAll(value, string(rune(0)), "")
	if value == "" {
		return ""
	}
	return "'" + strings.ReplaceAll(value, "'", `'\''`) + "'"
}

func (s *curlScript) secret(field, value string) string {
	if s.includeSecrets {
		return value
	}
	return s.redactor.value(field, value)
}

func (s *curlScript) command(request workspace.Request) string {
	body := s.body(request)
	method := request.Method
	if method == methodGraphQL {
		method = "POST"
	}
	if !validMethod(method) {
		method = defaultMethod
	}
	address, extra, authHeaders := s.authorization(request)
	headers := enabledRows(readRows(request.Headers))
	sent := make([]engine.HeaderEntry, 0, len(headers)+len(authHeaders)+1)
	for _, header := range headers {
		if !writableHeader(header.Key) {
			s.left.flagUnique(locales.ImporterExportKeysLeft, header.Key)
			continue
		}
		sent = append(sent, s.headerEntry(header.Key, s.headerValue(header)))
	}
	for _, header := range authHeaders {
		sent = append(sent, s.headerEntry(header.Key, header.Value))
	}
	if body.contentType != "" && !namesHeader(append(headers, authHeaders...), engine.HeaderContentType) {
		sent = append(sent, s.headerEntry(engine.HeaderContentType, body.contentType))
	}
	spec := engine.CurlSpec{
		Method:            method,
		URL:               address,
		Headers:           sent,
		Body:              body.raw,
		File:              body.file,
		Fields:            body.fields,
		Parts:             body.parts,
		HTTPVersion:       request.Options.HTTPVersion,
		Proxy:             s.proxy(request.Options.Proxy),
		NoFollowRedirects: request.Options.NoFollowRedirects,
		Globoff:           needsGlobOff(address),
		Extra:             extra,
		Quote:             s.quote,
	}
	if seconds, set := engine.CurlMaxTime(request.Options); set {
		spec.MaxTimeSeconds = &seconds
	}
	return "# " + oneLine(request.Name) + "\n" + spec.Command() + "\n\n"
}

func (s *curlScript) authorization(request workspace.Request) (string, []string, []row) {
	auth := request.Auth
	address := request.URL
	if !s.includeSecrets {
		address = s.redactor.query(s.redactor.userinfo(address))
	}
	switch auth.Type {
	case engine.AuthBasic, engine.AuthDigest, engine.AuthNTLM:
		flagName := map[string]string{engine.AuthBasic: "-u", engine.AuthDigest: "--digest -u", engine.AuthNTLM: "--ntlm -u"}[auth.Type]
		credentials := auth.Username + ":" + s.secret("PASSWORD", auth.Password)
		return address, []string{flagName + " " + s.quote(credentials)}, nil
	case engine.AuthKerberos:
		credentials := auth.Kerberos.Username + ":" + s.secret("PASSWORD", auth.Kerberos.Password)
		return address, []string{"--negotiate -u " + s.quote(credentials)}, nil
	case engine.AuthBearer:
		return address, nil, []row{{Key: "Authorization", Value: "Bearer " + s.secret("TOKEN", auth.Token), Enabled: true}}
	case engine.AuthAPIKey:
		value := s.secret("API_KEY", auth.Value)
		if auth.In == inQuery {
			return appendQuery(address, []row{{Key: auth.Key, Value: value, Enabled: true}}), nil, nil
		}
		return address, nil, []row{{Key: auth.Key, Value: value, Enabled: true}}
	case engine.AuthAWSV4:
		if auth.AWS.Profile != "" && auth.AWS.AccessKey == "" && auth.AWS.SecretKey == "" {
			s.left.flagUnique(locales.ImporterExportAuthLeft, request.Name)
			return address, nil, nil
		}
		argument := fmt.Sprintf("--aws-sigv4 %s --user %s", s.quote("aws:amz:"+auth.AWS.Region+":"+auth.AWS.Service), s.quote(auth.AWS.AccessKey+":"+s.secret("SECRET_KEY", auth.AWS.SecretKey)))
		return address, []string{argument}, nil
	}
	if hasSignIn(auth) {
		s.left.flagUnique(locales.ImporterExportAuthLeft, request.Name)
	}
	return address, nil, nil
}

func (s *curlScript) headerEntry(key, value string) engine.HeaderEntry {
	return engine.HeaderEntry{Key: strings.TrimLeft(key, "@"), Value: value}
}

func validMethod(method string) bool {
	if method == "" || method != strings.ToUpper(method) {
		return false
	}
	for _, r := range method {
		if !strings.ContainsRune(tokenCharacters, r) && (r < 'A' || r > 'Z') && (r < '0' || r > '9') {
			return false
		}
	}
	return true
}

func (s *curlScript) headerValue(header row) string {
	if !redact.IsSensitiveName(header.Key) {
		return header.Value
	}
	return s.secret(header.Key, header.Value)
}

func namesHeader(headers []row, name string) bool {
	return slices.ContainsFunc(headers, func(header row) bool { return strings.EqualFold(header.Key, name) })
}

type curlBody struct {
	raw         string
	file        string
	fields      []engine.HeaderEntry
	parts       []engine.PreparedPart
	contentType string
}

func (s *curlScript) body(request workspace.Request) curlBody {
	if !s.includeSecrets {
		request = s.redactor.body(request)
		request.GraphqlVariables = s.redactor.text(request.GraphqlVariables, shapeJSON)
	}
	if request.Method == methodGraphQL {
		payload := `{"query":` + quoteJSON(request.GraphqlQuery)
		if strings.TrimSpace(request.GraphqlVariables) != "" {
			payload += `,"variables":` + request.GraphqlVariables
		}
		return curlBody{raw: payload + "}", contentType: engine.DefaultContentTypes[engine.BodyJSON]}
	}
	switch request.BodyType {
	case engine.BodyJSON, engine.BodyText, engine.BodyXML:
		if strings.TrimSpace(request.Body) == "" {
			return curlBody{}
		}
		text := request.Body
		if request.BodyType == engine.BodyJSON {
			text = engine.StripJSONComments(text)
			if strings.TrimSpace(text) == "" {
				return curlBody{}
			}
		}
		return curlBody{raw: text, contentType: engine.DefaultContentTypes[request.BodyType]}
	case engine.BodyForm:
		return curlBody{fields: s.formFields(s.sensitiveRows(readRows(request.Body)))}
	case engine.BodyMultipart:
		return curlBody{parts: s.multipartParts(s.sensitiveRows(readRows(request.Body)))}
	case engine.BodyBinary:
		if name, contentType, ok := binaryFile(request); ok {
			return curlBody{file: name, contentType: contentType}
		}
	}
	return curlBody{}
}

func (s *curlScript) sensitiveRows(rows []row) []row {
	redacted := append([]row(nil), rows...)
	for index, candidate := range redacted {
		if candidate.Type != rowTypeFile && redact.IsSensitiveName(candidate.Key) {
			redacted[index].Value = s.secret(candidate.Key, candidate.Value)
		}
	}
	return redacted
}

func (s *curlScript) formFields(rows []row) []engine.HeaderEntry {
	var fields []engine.HeaderEntry
	for _, candidate := range enabledRows(rows) {
		fields = append(fields, engine.HeaderEntry{Key: formFieldName(candidate.Key), Value: candidate.Value})
	}
	return fields
}

func formFieldName(name string) string {
	if strings.Contains(name, variableOpen) {
		return name
	}
	return url.QueryEscape(name)
}

func (s *curlScript) multipartParts(rows []row) []engine.PreparedPart {
	var parts []engine.PreparedPart
	for _, candidate := range enabledRows(rows) {
		if candidate.Type != rowTypeFile {
			parts = append(parts, engine.PreparedPart{Name: candidate.Key, Value: candidate.Value})
			continue
		}
		if name, ok := fileName(candidate); ok {
			parts = append(parts, engine.PreparedPart{Name: candidate.Key, File: &name})
			continue
		}
		s.left.flagUnique(locales.ImporterExportPartsLeft, s.redactor.owner)
	}
	return parts
}

func carriesFormSyntax(value string) bool {
	return strings.ContainsAny(value, curlFormSyntax) || strings.Contains(value, variableOpen) || strings.Contains(value, variableClose)
}

func fileName(candidate row) (string, bool) {
	name := cmp.Or(baseName(candidate.FileName), fallbackFileName)
	if carriesFormSyntax(candidate.Key) || carriesFormSyntax(name) {
		return "", false
	}
	return name, true
}

func quoteJSON(value string) string {
	encoded, err := json.Marshal(value)
	if err != nil {
		return `""`
	}
	return string(encoded)
}
