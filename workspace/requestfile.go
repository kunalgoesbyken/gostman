package workspace

import (
	"github.com/kunalgoesbyken/gostman/engine"
	"go.yaml.in/yaml/v3"
)

const (
	linkKey      = "link"
	emptyObject  = "{}"
	emptyList    = "[]"
	defaultGrant = "client_credentials"
)

var (
	requestKeys = []string{
		"id", "name", "link", "description", "tags", "order", "method", "url", "queryParams", "headers", "auth", "bodyType", "body",
		"graphqlQuery", "graphqlVariables", "grpcMethod", "grpcMessage", "grpcProtos", "grpcImportRoots", "mcpMethod", "mcpTool", "mcpArguments", "socketProtocol", "socketMessages", "vars", "options",
		"extractors", "assertions", "preScript", "postScript", "examples", "notes", "jsonDepth", "defaultView", "timestamp",
	}
	requestMarkers = []string{"method", "url", linkKey}
	linkKeys       = []string{"id", "name", linkKey, "order"}
	authKeys       = []string{"type", "username", "password", "token", "key", "value", "in", "oauth2", "domain", "aws", "oauth1", "edgegrid", "jwt", "asap", "hawk", "wssecurity", "kerberos"}
	oauth2Keys     = []string{
		"grant", "authUrl", "tokenUrl", "clientId", "clientSecret", "scope", "username", "password",
		"callbackUrl", "credentialsIn", "pkce", "headerPrefix", "accessToken", "refreshToken", "expiresAt", "resource", "params", "issuer", "deviceUrl", "sendIdToken",
	}
	optionKeys = []string{"timeoutMs", "noFollowRedirects", "insecureTLS", "stream", "streamReconnect", "streamMaxEvents", "streamMaxSeconds", "skipCookies", "discardCookies", "socketIoPath", "socketIoAuth", "httpVersion", "rpcTransport", "conditions", "proxy"}
)

type requestExtras struct {
	request []*yaml.Node
	auth    []*yaml.Node
	oauth2  []*yaml.Node
	options []*yaml.Node
}

type requestDocument struct {
	request Request
	order   int64
	extras  requestExtras
}

type requestContent struct {
	request Request
	order   int64
}

func isRowBody(bodyType string) bool {
	return bodyType == engine.BodyForm || bodyType == engine.BodyMultipart
}

func isEmptyPairs(text string) bool {
	return text == "" || text == emptyObject || text == emptyList
}

func (b nodeBuilder) pairs(text string) *yaml.Node {
	if isEmptyPairs(text) {
		return nil
	}
	return b.rows(text)
}

func (b nodeBuilder) body(request Request) *yaml.Node {
	switch {
	case isRowBody(request.BodyType):
		return b.rows(request.Body)
	case request.BodyType == engine.BodyBinary:
		return b.jsonText(request.Body)
	}
	return b.text(request.Body)
}

func (b nodeBuilder) graphqlVariables(text string) *yaml.Node {
	if text == emptyObject {
		return nil
	}
	return b.text(text)
}

func withOAuth2Defaults(config engine.OAuth2) engine.OAuth2 {
	if config.WithoutTokens() == (engine.OAuth2{}) {
		return engine.OAuth2{Grant: defaultGrant, PKCE: true}
	}
	return config
}

func (b nodeBuilder) oauth2(config engine.OAuth2, extras []*yaml.Node) *yaml.Node {
	config = withOAuth2Defaults(config)
	node := mappingNode()
	if config.Grant != defaultGrant {
		setField(node, "grant", b.explicitText(config.Grant))
	}
	setField(node, "authUrl", b.text(config.AuthURL))
	setField(node, "tokenUrl", b.text(config.TokenURL))
	setField(node, "clientId", b.text(config.ClientID))
	setField(node, "clientSecret", b.text(config.ClientSecret))
	setField(node, "scope", b.text(config.Scope))
	setField(node, "username", b.text(config.Username))
	setField(node, "password", b.text(config.Password))
	setField(node, "callbackUrl", b.text(config.CallbackURL))
	setField(node, "credentialsIn", b.text(config.CredentialsIn))
	if !config.PKCE {
		setField(node, "pkce", flagNode(false))
	}
	setField(node, "headerPrefix", b.text(config.HeaderPrefix))
	setField(node, "resource", b.text(config.Resource))
	setField(node, "params", b.pairs(config.Params))
	setField(node, "issuer", b.text(config.Issuer))
	setField(node, "deviceUrl", b.text(config.DeviceURL))
	setField(node, "sendIdToken", setFlagNode(config.SendIDToken))
	node.Content = append(node.Content, extras...)
	return filledMapping(node)
}

func (b nodeBuilder) auth(auth engine.Auth, extras requestExtras) *yaml.Node {
	node := mappingNode()
	setField(node, "type", b.text(auth.Type))
	setField(node, "username", b.text(auth.Username))
	setField(node, "password", b.text(auth.Password))
	setField(node, "token", b.text(auth.Token))
	setField(node, "key", b.text(auth.Key))
	setField(node, "value", b.text(auth.Value))
	setField(node, "in", b.text(auth.In))
	setField(node, "oauth2", b.oauth2(auth.OAuth2, extras.oauth2))
	setField(node, "domain", b.text(auth.Domain))
	setField(node, "aws", b.section(awsFields(&auth.AWS)))
	setField(node, "oauth1", b.section(oauth1Fields(&auth.OAuth1)))
	setField(node, "edgegrid", b.section(edgeGridFields(&auth.EdgeGrid)))
	setField(node, "jwt", b.section(jwtFields(&auth.JWT)))
	setField(node, "asap", b.section(asapFields(&auth.ASAP)))
	setField(node, "hawk", b.section(hawkFields(&auth.Hawk)))
	setField(node, "wssecurity", b.section(wsSecurityFields(&auth.WSSecurity)))
	setField(node, "kerberos", b.section(kerberosFields(&auth.Kerberos)))
	node.Content = append(node.Content, extras.auth...)
	return filledMapping(node)
}

func (b nodeBuilder) options(options engine.Options, extras []*yaml.Node) *yaml.Node {
	node := mappingNode()
	setField(node, "timeoutMs", integerNode(int64(options.TimeoutMs)))
	setField(node, "noFollowRedirects", setFlagNode(options.NoFollowRedirects))
	setField(node, "insecureTLS", setFlagNode(options.InsecureTLS))
	setField(node, "stream", setFlagNode(options.Stream))
	setField(node, "streamReconnect", setFlagNode(options.StreamReconnect))
	setField(node, "streamMaxEvents", integerNode(int64(options.StreamMaxEvents)))
	setField(node, "streamMaxSeconds", integerNode(int64(options.StreamMaxSeconds)))
	setField(node, "skipCookies", setFlagNode(options.SkipCookies))
	setField(node, "discardCookies", setFlagNode(options.DiscardCookies))
	setField(node, "socketIoPath", b.text(options.SocketIOPath))
	setField(node, "socketIoAuth", b.text(options.SocketIOAuth))
	setField(node, "httpVersion", b.text(string(options.HTTPVersion)))
	setField(node, "rpcTransport", b.text(string(options.RPCTransport)))
	setField(node, "conditions", b.conditions(options.Conditions))
	setField(node, "proxy", b.proxy(options.Proxy))
	node.Content = append(node.Content, extras...)
	return filledMapping(node)
}

func (b nodeBuilder) link(document requestDocument) *yaml.Node {
	request := document.request
	root := mappingNode()
	setField(root, "id", b.text(request.Id))
	setField(root, "name", b.text(request.Name))
	setField(root, linkKey, b.text(request.LinkedTo))
	setField(root, "order", integerNode(document.order))
	root.Content = append(root.Content, document.extras.request...)
	return root
}

func (b nodeBuilder) request(document requestDocument) *yaml.Node {
	request := document.request
	if request.LinkedTo != "" {
		return b.link(document)
	}
	root := mappingNode()
	setField(root, "id", b.text(request.Id))
	setField(root, "name", b.text(request.Name))
	setField(root, "description", b.text(request.Description))
	setField(root, "tags", b.textList(NormalizeTags(request.Tags)))
	setField(root, "order", integerNode(document.order))
	setField(root, "method", b.text(request.Method))
	setField(root, "url", b.text(request.URL))
	setField(root, "queryParams", b.pairs(request.QueryParams))
	setField(root, "headers", b.pairs(request.Headers))
	setField(root, "auth", b.auth(request.Auth, document.extras))
	setField(root, "bodyType", b.text(request.BodyType))
	setField(root, "body", b.body(request))
	setField(root, "graphqlQuery", b.text(request.GraphqlQuery))
	setField(root, "graphqlVariables", b.graphqlVariables(request.GraphqlVariables))
	setField(root, "grpcMethod", b.text(request.GrpcMethod))
	setField(root, "grpcMessage", b.text(request.GrpcMessage))
	setField(root, "grpcProtos", b.jsonText(request.GrpcProtos))
	setField(root, "grpcImportRoots", b.text(request.GrpcImportRoots))
	setField(root, "mcpMethod", b.text(request.McpMethod))
	setField(root, "mcpTool", b.text(request.McpTool))
	setField(root, "mcpArguments", b.text(request.McpArguments))
	setField(root, "socketProtocol", b.text(request.SocketProtocol))
	setField(root, "socketMessages", b.jsonText(request.SocketMessages))
	setField(root, "vars", b.pairs(request.Vars))
	setField(root, "options", b.options(request.Options, document.extras.options))
	setField(root, "extractors", b.rows(request.Extractors))
	setField(root, "assertions", b.rows(request.Assertions))
	setField(root, "preScript", b.text(request.PreScript))
	setField(root, "postScript", b.text(request.PostScript))
	setField(root, "examples", b.jsonText(request.Examples))
	setField(root, "notes", b.jsonText(request.Notes))
	setField(root, "jsonDepth", b.text(request.JsonDepth))
	setField(root, "defaultView", b.text(request.DefaultView))
	setField(root, "timestamp", b.text(request.Timestamp))
	root.Content = append(root.Content, document.extras.request...)
	return root
}

func (r *fieldReader) pairs(key string) string {
	if !r.has(key) {
		return emptyObject
	}
	return r.jsonText(key, false, withEnabledDefaults)
}

func (r *fieldReader) optionalPairs(key string) string {
	if !r.has(key) {
		return ""
	}
	return r.jsonText(key, false, withEnabledDefaults)
}

func (r *fieldReader) body(bodyType string) string {
	if isRowBody(bodyType) {
		return r.jsonText("body", false, withEnabledDefaults)
	}
	return r.jsonText("body", false, unchanged)
}

func (r *fieldReader) graphqlVariables() string {
	if !r.has("graphqlVariables") {
		return emptyObject
	}
	return r.text("graphqlVariables")
}

func readOAuth2(node *yaml.Node, failure *error) (engine.OAuth2, []*yaml.Node) {
	fields := readFields(node, oauth2Keys, failure)
	config := engine.OAuth2{
		Grant:         defaultGrant,
		AuthURL:       fields.text("authUrl"),
		TokenURL:      fields.text("tokenUrl"),
		ClientID:      fields.text("clientId"),
		ClientSecret:  fields.text("clientSecret"),
		Scope:         fields.text("scope"),
		Username:      fields.text("username"),
		Password:      fields.text("password"),
		CallbackURL:   fields.text("callbackUrl"),
		CredentialsIn: fields.text("credentialsIn"),
		PKCE:          fields.flag("pkce", true),
		HeaderPrefix:  fields.text("headerPrefix"),
		Resource:      fields.text("resource"),
		Params:        fields.optionalPairs("params"),
		Issuer:        fields.text("issuer"),
		DeviceURL:     fields.text("deviceUrl"),
		SendIDToken:   fields.flag("sendIdToken", false),
	}
	if fields.has("grant") {
		config.Grant = fields.text("grant")
	}
	return config, fields.extras
}

func readAuth(node *yaml.Node, extras *requestExtras, failure *error) engine.Auth {
	fields := readFields(node, authKeys, failure)
	extras.auth = fields.extras
	auth := engine.Auth{
		Type:     fields.text("type"),
		Username: fields.text("username"),
		Password: fields.text("password"),
		Token:    fields.text("token"),
		Key:      fields.text("key"),
		Value:    fields.text("value"),
		In:       fields.text("in"),
		Domain:   fields.text("domain"),
	}
	readSection(fields.fields["aws"], awsFields(&auth.AWS), failure)
	readSection(fields.fields["oauth1"], oauth1Fields(&auth.OAuth1), failure)
	readSection(fields.fields["edgegrid"], edgeGridFields(&auth.EdgeGrid), failure)
	readSection(fields.fields["jwt"], jwtFields(&auth.JWT), failure)
	readSection(fields.fields["asap"], asapFields(&auth.ASAP), failure)
	readSection(fields.fields["hawk"], hawkFields(&auth.Hawk), failure)
	readSection(fields.fields["wssecurity"], wsSecurityFields(&auth.WSSecurity), failure)
	readSection(fields.fields["kerberos"], kerberosFields(&auth.Kerberos), failure)
	auth.OAuth2, extras.oauth2 = readOAuth2(fields.fields["oauth2"], failure)
	return auth
}

func readOptions(node *yaml.Node, extras *requestExtras, failure *error) engine.Options {
	fields := readFields(node, optionKeys, failure)
	extras.options = fields.extras
	options := engine.Options{
		TimeoutMs:         int(fields.integer("timeoutMs")),
		NoFollowRedirects: fields.flag("noFollowRedirects", false),
		InsecureTLS:       fields.flag("insecureTLS", false),
		Stream:            fields.flag("stream", false),
		StreamReconnect:   fields.flag("streamReconnect", false),
		StreamMaxEvents:   int(fields.integer("streamMaxEvents")),
		StreamMaxSeconds:  int(fields.integer("streamMaxSeconds")),
		SkipCookies:       fields.flag("skipCookies", false),
		DiscardCookies:    fields.flag("discardCookies", false),
		SocketIOPath:      fields.text("socketIoPath"),
		SocketIOAuth:      fields.text("socketIoAuth"),
	}
	options.Conditions = readConditions(fields.fields["conditions"], failure)
	options.Proxy = readProxy(fields.fields["proxy"], failure)
	var err error
	if options.HTTPVersion, err = engine.ParseHTTPVersion(fields.text("httpVersion")); err != nil && *failure == nil {
		*failure = err
	}
	if options.RPCTransport, err = engine.ParseRPCTransport(fields.text("rpcTransport")); err != nil && *failure == nil {
		*failure = err
	}
	return options
}

func (r *fieldReader) link() string {
	if !r.has(linkKey) {
		return ""
	}
	target := r.text(linkKey)
	if target == "" {
		r.fail(failAt(r.fields[linkKey], "link must name the id of the request it points to"))
		return ""
	}
	for _, key := range requestKeys {
		if r.has(key) && !isKnownKey(linkKeys, key) {
			r.fail(failAt(r.fields[key], "a link holds only id, name, link and order, so remove "+key))
		}
	}
	return target
}

func readLink(fields *fieldReader, document requestDocument) requestDocument {
	document.request = Request{Id: fields.text("id"), Name: fields.text("name"), LinkedTo: fields.link()}
	return document
}

func readRequest(root *yaml.Node) (requestDocument, error) {
	var failure error
	fields := readFields(root, requestKeys, &failure)
	document := requestDocument{order: fields.integer("order")}
	document.extras.request = fields.extras
	if fields.has(linkKey) {
		document = readLink(fields, document)
		return document, failure
	}
	bodyType := fields.text("bodyType")
	document.request = Request{
		Id:               fields.text("id"),
		Name:             fields.text("name"),
		Description:      fields.text("description"),
		Tags:             NormalizeTags(fields.textList("tags")),
		URL:              fields.text("url"),
		Method:           fields.text("method"),
		Headers:          fields.pairs("headers"),
		Body:             fields.body(bodyType),
		BodyType:         bodyType,
		QueryParams:      fields.pairs("queryParams"),
		GraphqlQuery:     fields.text("graphqlQuery"),
		GraphqlVariables: fields.graphqlVariables(),
		Auth:             readAuth(fields.fields["auth"], &document.extras, &failure),
		Options:          readOptions(fields.fields["options"], &document.extras, &failure),
		Extractors:       fields.jsonText("extractors", false, withEnabledDefaults),
		Assertions:       fields.jsonText("assertions", false, withEnabledDefaults),
		PreScript:        fields.text("preScript"),
		PostScript:       fields.text("postScript"),
		GrpcMethod:       fields.text("grpcMethod"),
		GrpcMessage:      fields.text("grpcMessage"),
		GrpcProtos:       fields.jsonText("grpcProtos", false, unchanged),
		GrpcImportRoots:  fields.text("grpcImportRoots"),
		McpMethod:        fields.text("mcpMethod"),
		McpTool:          fields.text("mcpTool"),
		McpArguments:     fields.text("mcpArguments"),
		SocketProtocol:   fields.text("socketProtocol"),
		SocketMessages:   fields.jsonText("socketMessages", false, unchanged),
		Vars:             fields.pairs("vars"),
		Examples:         fields.jsonText("examples", false, unchanged),
		Notes:            fields.jsonText("notes", false, unchanged),
		JsonDepth:        fields.text("jsonDepth"),
		DefaultView:      fields.text("defaultView"),
		Timestamp:        fields.text("timestamp"),
	}
	return document, failure
}

func isRequestDocument(root *yaml.Node) bool {
	for i := 0; i+1 < len(root.Content); i += 2 {
		if isKnownKey(requestMarkers, root.Content[i].Value) {
			return true
		}
	}
	return false
}

func readRequestFile(root *yaml.Node) (requestDocument, error) {
	if !isRequestDocument(root) {
		return requestDocument{}, &fileError{message: "not a request", foreign: true}
	}
	return readRequest(root)
}

func readRequestContent(root *yaml.Node) (requestContent, error) {
	document, err := readRequest(root)
	return requestContent{request: document.request, order: document.order}, err
}

func normalizeRequest(document requestDocument) (Request, error) {
	content, err := readRequestContent(nodeBuilder{}.request(document))
	return content.request, err
}

func encodeRequest(previous []byte, document requestDocument) ([]byte, error) {
	build := func(builder nodeBuilder) *yaml.Node { return builder.request(document) }
	return encodeOver(previous, build, readRequestContent)
}
