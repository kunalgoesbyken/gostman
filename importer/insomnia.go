package importer

import (
	"context"
	"fmt"
	"sort"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/openapi"
)

type insomniaImport struct {
	c         *collector
	space     insomniaSpace
	templates *insomniaTemplates
	ids       map[string]string
	targets   map[string]string
	names     map[string]string
	built     map[string]int
	visited   map[*insomniaNode]bool
	root      string
}

func (c *collector) importInsomnia(ctx context.Context, config Config, name string, space insomniaSpace) {
	names := map[string]string{}
	var paths []requestPath
	collectInsomniaNames(space.nodes, names, &paths, 0)
	ids, targets := requestTargets(paths)
	session := &insomniaImport{c: c, space: space, templates: newInsomniaTemplates(names), ids: ids, targets: targets, names: names, built: map[string]int{}, visited: map[*insomniaNode]bool{}}
	switch {
	case len(space.nodes) > 0 || len(space.mocks) > 0:
		rootID := c.addScopedFolder(name, "", scope{description: session.specDescription(space.description)})
		session.root = rootID
		session.nodes(space.nodes, rootID, 0)
		session.mocks(name, rootID)
	case space.spec != "":
		session.generate(ctx, config)
	}
	session.unitTests()
	session.attachLinks()
	session.environments()
	session.report(name)
	c.summarizeScripts(insomniaDialect, name)
}

func collectInsomniaNames(nodes []*insomniaNode, names map[string]string, paths *[]requestPath, depth int) {
	if depth > limits.MaxFolderDepth {
		return
	}
	for _, node := range nodes {
		if node.kind == insomniaGroup {
			collectInsomniaNames(node.children, names, paths, depth+1)
			continue
		}
		id := insomniaID(node.fields)
		names[id] = cleanName(text(node.fields["name"]), untitledRequest)
		*paths = append(*paths, requestPath{path: id, name: names[id]})
	}
}

func insomniaID(fields map[string]any) string {
	if id := text(fields["_id"]); id != "" {
		return id
	}
	return text(object(fields["meta"])["id"])
}

func (s *insomniaImport) specDescription(description string) string {
	if s.space.spec == "" {
		return description
	}
	s.c.lead(locales.New(locales.ImporterInsomniaSpec, locales.Params{"name": s.space.name}))
	return joinScripts([]string{description, "```yaml\n" + strings.TrimRight(s.space.spec, "\n") + "\n```"})
}

func (s *insomniaImport) generate(ctx context.Context, config Config) {
	loaded, err := openapi.Load(ctx, openapi.Source{Text: s.space.spec}, config.openAPI())
	if err != nil {
		s.c.skip(locales.ImporterSkipFileError, locales.Params{"file": s.space.name, "detail": err.Error()})
		return
	}
	s.c.addGenerated(loaded.Generate(openapi.Selection{}))
}

func (s *insomniaImport) nodes(nodes []*insomniaNode, folderID string, depth int) {
	c := s.c
	if depth >= limits.MaxFolderDepth {
		c.warnDepth()
		return
	}
	sort.SliceStable(nodes, func(i, j int) bool { return nodes[i].sortKey < nodes[j].sortKey })
	for _, node := range nodes {
		if s.visited[node] {
			continue
		}
		if !c.room() {
			return
		}
		s.visited[node] = true
		if node.kind == insomniaGroup {
			name := text(node.fields["name"])
			id := c.addScopedFolder(name, folderID, s.folderScope(node.fields, cleanName(name, untitledFolder)))
			s.nodes(node.children, id, depth+1)
			continue
		}
		s.request(node, folderID)
	}
}

func (s *insomniaImport) folderScope(fields map[string]any, name string) scope {
	s.templates.owner = name
	inherited := scope{description: insomniaDescription(fields)}
	inherited.headers = s.rows(fields["headers"])
	for _, variable := range s.flatten(object(fields["environment"])) {
		inherited.vars = append(inherited.vars, row{Key: variable.name, Value: variable.value, Enabled: true})
	}
	inherited.auth = s.auth(object(fields["authentication"]), name)
	inherited.pre, inherited.post = s.scripts(fields, placeLabel(labelFolder, name))
	return inherited
}

func insomniaDescription(fields map[string]any) string {
	if value := text(fields["description"]); value != "" {
		return value
	}
	return text(object(fields["meta"])["description"])
}

func (s *insomniaImport) scripts(fields map[string]any, label locales.Message) (string, string) {
	scripts := object(fields["scripts"])
	pre := text(fields["preRequestScript"]) + text(scripts["preRequest"])
	post := text(fields["afterResponseScript"]) + text(scripts["afterResponse"])
	return s.c.translateScript(insomniaDialect, label, stagePre, pre), s.c.translateScript(insomniaDialect, label, stageAfter, post)
}

func (s *insomniaImport) rows(value any) []row {
	var rows []row
	for _, entry := range objects(value) {
		rows = append(rows, row{Key: s.templates.convert(text(entry["name"])), Value: s.templates.convert(text(entry["value"])), Enabled: !flag(entry["disabled"])})
	}
	return keyedRows(rows)
}

func (s *insomniaImport) request(node *insomniaNode, folderID string) {
	fields := node.fields
	id := insomniaID(fields)
	name := s.names[id]
	s.templates.owner = name
	s.templates.takePrompts()
	request := parts{id: s.ids[id], name: name, description: insomniaDescription(fields), headers: s.rows(fields["headers"])}
	request.preScript, request.postScript = s.scripts(fields, placeLabel(labelRequest, name))
	request.auth = s.auth(object(fields["authentication"]), name)
	switch node.kind {
	case insomniaRequest:
		s.httpRequest(fields, &request)
	case insomniaGrpc:
		s.grpcRequest(fields, &request)
	case insomniaSocket:
		s.socketRequest(fields, node.payloads, &request)
	case insomniaSocketIO:
		s.socketIORequest(fields, node.payloads, &request)
	case insomniaMcp:
		s.mcpRequest(fields, &request)
	}
	for _, prompt := range s.templates.takePrompts() {
		request.vars = withRow(request.vars, prompt)
	}
	before := len(s.c.Requests)
	s.c.build(request, folderID)
	if len(s.c.Requests) > before {
		s.built[id] = before
	}
}

func (s *insomniaImport) address(fields map[string]any, request *parts) {
	params := s.rows(fields["parameters"])
	address, vars := pathParamVariables(s.templates.convert(text(fields["url"])), s.rows(fields["pathParameters"]))
	request.url, request.params, request.vars = address, params, vars
}

func (s *insomniaImport) httpRequest(fields map[string]any, request *parts) {
	request.method = text(fields["method"])
	s.address(fields, request)
	request.options = insomniaOptions(fields)
	s.body(object(fields["body"]), request)
}

func insomniaOptions(fields map[string]any) engine.Options {
	following := text(fields["settingFollowRedirects"])
	sending, storing := fields["settingSendCookies"], fields["settingStoreCookies"]
	if settings := object(fields["settings"]); settings != nil {
		cookies := object(settings["cookies"])
		following, sending, storing = text(settings["followRedirects"]), cookies["send"], cookies["store"]
	}
	return engine.Options{NoFollowRedirects: following == "off", SkipCookies: sending == false, DiscardCookies: storing == false}
}

func (s *insomniaImport) body(body map[string]any, request *parts) {
	if body == nil {
		return
	}
	content := s.templates.convert(text(body["text"]))
	mime := text(body["mimeType"])
	switch {
	case mime == "application/graphql":
		request.method = methodGraphQL
		request.graphqlQuery, request.graphqlVars = splitGraphQL(content)
	case mime == "application/x-www-form-urlencoded":
		request.body, request.bodyType = jsonList(s.rows(body["params"])), engine.BodyForm
	case mime == "multipart/form-data":
		rows := s.multipart(body["params"])
		request.body, request.bodyType, request.needsFiles = jsonList(rows), engine.BodyMultipart, anyFile(rows)
	case mime == "application/octet-stream":
		request.bodyType, request.needsFiles = engine.BodyBinary, true
	case content != "":
		request.body, request.bodyType = content, bodyTypeOfMime(mime)
	}
}

func (s *insomniaImport) multipart(value any) []row {
	var rows []row
	for _, entry := range objects(value) {
		candidate := row{Key: s.templates.convert(text(entry["name"])), Enabled: !flag(entry["disabled"]), Type: rowTypeText}
		if text(entry["type"]) == rowTypeFile {
			candidate.Type, candidate.FileName = rowTypeFile, baseName(text(entry["fileName"]))
		} else {
			candidate.Value = s.templates.convert(text(entry["value"]))
		}
		rows = append(rows, candidate)
	}
	return keyedRows(rows)
}

func splitGraphQL(content string) (string, string) {
	payload, err := decodeStructured(content)
	fields := object(payload)
	if err != nil || fields == nil {
		return content, ""
	}
	return text(fields["query"]), graphqlVariables(fields["variables"])
}

func (s *insomniaImport) grpcRequest(fields map[string]any, request *parts) {
	s.c.grpcParts("", grpcCall{
		url:      s.templates.convert(text(fields["url"])),
		method:   text(fields["protoMethodName"]),
		messages: []string{s.templates.convert(text(object(fields["body"])["text"]))},
	}, request)
	request.headers = s.rows(fields["metadata"])
	if reflection := object(fields["reflectionApi"]); flag(reflection["enabled"]) {
		s.c.flag(locales.ImporterBufReflection, request.name)
	}
	protoID := text(fields["protoFileId"])
	if protoID == "" {
		return
	}
	files, found := s.space.protos[protoID]
	if !found {
		s.c.flag(locales.ImporterProtoMissing, request.name)
		return
	}
	s.c.attachProtos(request, files)
}

func (s *insomniaImport) socketRequest(fields map[string]any, payloads []map[string]any, request *parts) {
	s.address(fields, request)
	var messages []socketMessage
	for index, payload := range payloads {
		messages = append(messages, socketMessage{Name: cleanName(text(payload["name"]), fmt.Sprintf(untitledMessage, index+1)), Body: s.templates.convert(text(payload["value"]))})
	}
	socketParts(request.url, messages, request)
}

func (s *insomniaImport) socketIORequest(fields map[string]any, payloads []map[string]any, request *parts) {
	s.address(fields, request)
	for prefix, replacement := range socketURLSchemes {
		if rest, found := strings.CutPrefix(request.url, prefix); found {
			request.url = replacement + rest
		}
	}
	socketPath := text(fields["settingPath"])
	if settings := object(fields["settings"]); settings != nil {
		socketPath = text(settings["path"])
	}
	if socketPath != "" && strings.TrimSuffix(socketPath, "/") != socketIOPath {
		request.options.SocketIOPath = socketPath
	}
	var messages []socketMessage
	for index, payload := range payloads {
		event := text(payload["eventName"])
		arguments := objects(payload["args"])
		if len(arguments) > 1 {
			s.c.flag(locales.ImporterSocketIoArguments, request.name)
		}
		body := ""
		if len(arguments) > 0 {
			body = s.templates.convert(text(arguments[0]["value"]))
		}
		messages = append(messages, socketMessage{Name: cleanName(text(payload["name"]), cleanName(event, fmt.Sprintf(untitledMessage, index+1))), Body: body, Target: event})
	}
	socketParts(request.url, messages, request)
	request.socketProtocol = socketIOProtocol
}

func (s *insomniaImport) mcpRequest(fields map[string]any, request *parts) {
	request.method = methodMCP
	request.url = s.templates.convert(text(fields["url"]))
	if text(fields["transportType"]) == insomniaStdio {
		request.url = mcpCommandPrefix + request.url
		request.headers = s.rows(fields["env"])
	}
}

func (s *insomniaImport) auth(auth map[string]any, name string) *engine.Auth {
	kind := text(auth["type"])
	if auth == nil || kind == "" || kind == engine.AuthInherit {
		return nil
	}
	converted, supported := s.convertAuth(auth, kind, name)
	return s.c.checkedAuth(name, converted, supported)
}

func (s *insomniaImport) convertAuth(auth map[string]any, kind, name string) (engine.Auth, bool) {
	if kind == authNone || flag(auth["disabled"]) {
		return engine.Auth{}, true
	}
	value := func(key string) string { return s.templates.convert(text(auth[key])) }
	switch kind {
	case engine.AuthBasic, engine.AuthDigest:
		return credentialsAuth(kind, value("username"), value("password")), true
	case engine.AuthBearer:
		if prefix := value("prefix"); prefix != "" && !strings.EqualFold(prefix, "Bearer") {
			return apiKeyAuth("Authorization", prefix+" "+value("token"), false), true
		}
		return bearerAuth(value("token")), true
	case engine.AuthNTLM:
		return ntlmAuth(value("username"), value("password"), value("domain")), true
	case engine.AuthAPIKey:
		return apiKeyAuth(value("key"), value("value"), value("addTo") == "queryParams"), true
	case "iam":
		return awsAuth(value("accessKeyId"), value("secretAccessKey"), value("sessionToken"), value("region"), value("service")), true
	case engine.AuthOAuth1:
		return insomniaOAuth1(value), true
	case engine.AuthHawk:
		return hawkAuth(engine.HawkAuth{ID: value("id"), Key: value("key"), Algorithm: value("algorithm"), Ext: value("ext")}, flag(auth["validatePayload"])), true
	case engine.AuthASAP:
		return asapAuth(engine.ASAPAuth{
			Issuer: value("issuer"), Subject: value("subject"), Audience: value("audience"),
			KeyID: value("keyId"), PrivateKey: value("privateKey"), Claims: value("additionalClaims"),
		}), true
	case engine.AuthOAuth2:
		var params oauthParams
		params.audience(strings.ToLower(strings.TrimSpace(value("grantType"))), value("audience"))
		return oauth2Auth(oauth2Fields{
			Params: params.rows, Grant: value("grantType"), AuthURL: value("authorizationUrl"), TokenURL: value("accessTokenUrl"),
			ClientID: value("clientId"), ClientSecret: value("clientSecret"), Scope: value("scope"),
			Username: value("username"), Password: value("password"), CallbackURL: value("redirectUrl"),
			HeaderPrefix: value("tokenPrefix"), Resource: value("resource"),
			PKCE: flag(auth["usePkce"]), SecretInBody: flag(auth["credentialsInBody"]),
		})
	}
	return engine.Auth{}, false
}

func insomniaOAuth1(value func(string) string) engine.Auth {
	return engine.Auth{Type: engine.AuthOAuth1, OAuth1: engine.OAuth1Auth{
		ConsumerKey: value("consumerKey"), ConsumerSecret: value("consumerSecret"), Token: value("tokenKey"),
		TokenSecret: value("tokenSecret"), SignatureMethod: value("signatureMethod"), PrivateKey: value("privateKey"),
		Realm: value("realm"), Callback: value("callback"), Verifier: value("verifier"), Nonce: value("nonce"), Timestamp: value("timestamp"),
	}}
}
