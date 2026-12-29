package importer

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/url"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/workspace"
	"gopkg.in/yaml.v3"
)

const (
	openAPIVersion   = "3.0.3"
	exportVersion    = "1.0.0"
	maxInferredDepth = 32
	yamlIndent       = 2
	pathSeparator    = "/"
	pathParameter    = ":"
	binaryMime       = "application/octet-stream"
)

var openAPIMethods = map[string]bool{"get": true, "put": true, "post": true, "delete": true, "options": true, "head": true, "patch": true, "trace": true}

var reservedOpenAPIHeaders = map[string]bool{"accept": true, "content-type": true, "authorization": true}

func exportOpenAPI(collection workspace.Collection, left *flagSet) ([]File, error) {
	document := openAPIDocument(collection, left)
	encoded, err := json.MarshalIndent(document, "", "  ")
	if err != nil {
		return nil, err
	}
	return []File{{Name: "openapi.json", Text: string(encoded) + "\n"}}, nil
}

func exportOpenAPIYAML(collection workspace.Collection, left *flagSet) ([]File, error) {
	encoded, err := json.Marshal(openAPIDocument(collection, left))
	if err != nil {
		return nil, err
	}
	var node yaml.Node
	if err := yaml.Unmarshal(encoded, &node); err != nil {
		return nil, err
	}
	blockStyle(&node)
	var out bytes.Buffer
	encoder := yaml.NewEncoder(&out)
	encoder.SetIndent(yamlIndent)
	if err := encoder.Encode(&node); err != nil {
		return nil, err
	}
	return []File{{Name: "openapi.yaml", Text: out.String()}}, nil
}

func blockStyle(node *yaml.Node) {
	node.Style = 0
	for _, child := range node.Content {
		blockStyle(child)
	}
}

type openAPIFile struct {
	OpenAPI    string                    `json:"openapi"`
	Info       map[string]string         `json:"info"`
	Servers    []map[string]any          `json:"servers,omitempty"`
	Paths      map[string]map[string]any `json:"paths"`
	Components map[string]any            `json:"components,omitempty"`
}

type openAPIOperationFile struct {
	Summary     string                `json:"summary"`
	Description string                `json:"description,omitempty"`
	OperationID string                `json:"operationId"`
	Tags        []string              `json:"tags,omitempty"`
	Parameters  []map[string]any      `json:"parameters,omitempty"`
	RequestBody map[string]any        `json:"requestBody,omitempty"`
	Security    []map[string][]string `json:"security,omitempty"`
	Responses   map[string]any        `json:"responses"`
}

func openAPIDocument(collection workspace.Collection, left *flagSet) openAPIFile {
	paths := map[string]map[string]any{}
	schemes := map[string]any{}
	servers := []map[string]any{}
	knownServers := map[string]bool{}
	operationIDs := map[string]bool{}
	for _, request := range orderedRequests(collection) {
		method := strings.ToLower(request.Method)
		if request.Method == methodGraphQL {
			method = "post"
		}
		if !openAPIMethods[method] {
			left.flag(locales.ImporterExportRequestLeft, request.Name)
			continue
		}
		origin, route := splitOrigin(request.URL)
		if server := openAPIServer(origin); server != nil && !knownServers[origin] {
			knownServers[origin] = true
			servers = append(servers, server)
		}
		if paths[route] == nil {
			paths[route] = map[string]any{}
		}
		if taken, isTaken := paths[route][method].(*openAPIOperationFile); isTaken {
			if !addBodyExample(taken, request) {
				left.flag(locales.ImporterExportDuplicateLeft, request.Name)
			}
			continue
		}
		paths[route][method] = openAPIOperation(request, method, route, schemes, operationIDs, left)
	}
	document := openAPIFile{OpenAPI: openAPIVersion, Info: map[string]string{"title": exportName + " export", "version": exportVersion}, Servers: servers, Paths: paths}
	if len(schemes) > 0 {
		document.Components = map[string]any{"securitySchemes": schemes}
	}
	return document
}

func openAPIServer(origin string) map[string]any {
	if origin == "" {
		return nil
	}
	variables := map[string]any{}
	address := mapPlaceholders(origin, func(inner string) string {
		variables[inner] = map[string]string{"default": ""}
		return "{" + inner + "}"
	})
	server := map[string]any{"url": address}
	if len(variables) > 0 {
		server["variables"] = variables
	}
	return server
}

func splitOrigin(address string) (string, string) {
	base, _, _ := strings.Cut(address, "?")
	base, _, _ = strings.Cut(base, "#")
	if strings.HasPrefix(base, variableOpen) {
		if end := strings.Index(base, variableClose); end >= 0 {
			end += len(variableClose)
			return base[:end], openAPIPath(base[end:])
		}
	}
	parsed, err := url.Parse(base)
	if err != nil || parsed.Host == "" {
		return "", openAPIPath(base)
	}
	return parsed.Scheme + "://" + parsed.Host, openAPIPath(parsed.EscapedPath())
}

func openAPIPath(route string) string {
	converted := mapPlaceholders(route, func(inner string) string { return "{" + inner + "}" })
	segments := strings.Split(converted, pathSeparator)
	kept := make([]string, 0, len(segments))
	for index, segment := range segments {
		if name, found := strings.CutPrefix(segment, pathParameter); found && name != "" {
			segment = "{" + name + "}"
		}
		if segment != "" || index == len(segments)-1 {
			kept = append(kept, segment)
		}
	}
	return pathSeparator + strings.Join(kept, pathSeparator)
}

func pathParameterNames(route string) []string {
	var names []string
	for rest := route; ; {
		start := strings.Index(rest, "{")
		if start < 0 {
			return names
		}
		end := strings.Index(rest[start:], "}")
		if end < 0 {
			return names
		}
		if name := rest[start+1 : start+end]; !slices.Contains(names, name) {
			names = append(names, name)
		}
		rest = rest[start+end+1:]
	}
}

func addBodyExample(operation *openAPIOperationFile, request workspace.Request) bool {
	body := openAPIBody(request)
	if body == nil {
		return false
	}
	if operation.RequestBody == nil {
		operation.RequestBody = body
		return true
	}
	content := operation.RequestBody["content"].(map[string]any)
	added := false
	for mime, media := range body["content"].(map[string]any) {
		held, shared := content[mime].(map[string]any)
		if !shared {
			content[mime], added = media, true
			continue
		}
		added = addNamedExample(held, media.(map[string]any), operation.Summary, cmpName(oneLine(request.Name), strings.ToUpper(request.Method)+" "+request.URL)) || added
	}
	return added
}

func addNamedExample(held, media map[string]any, firstName, name string) bool {
	value, present := media["example"]
	if !present {
		return false
	}
	examples, named := held["examples"].(map[string]any)
	if !named {
		examples = map[string]any{}
		if first, hasFirst := held["example"]; hasFirst {
			examples[firstName] = map[string]any{"value": first}
			delete(held, "example")
		}
		held["examples"] = examples
	}
	used := map[string]bool{}
	for key := range examples {
		used[strings.ToLower(key)] = true
	}
	examples[uniqueName(used, name, "")] = map[string]any{"value": value}
	return true
}

func openAPIOperation(request workspace.Request, method, route string, schemes map[string]any, operationIDs map[string]bool, left *flagSet) *openAPIOperationFile {
	operation := &openAPIOperationFile{
		Summary:     cmpName(oneLine(request.Name), strings.ToUpper(method)+" "+route),
		Description: request.Description,
		OperationID: uniqueOperationID(request.Name, operationIDs),
		Tags:        workspace.NormalizeTags(request.Tags),
		Parameters:  openAPIParameters(request, route),
		RequestBody: openAPIBody(request),
		Responses:   map[string]any{"default": map[string]string{"description": "Response"}},
	}
	if scheme := securityScheme(request.Auth); scheme != nil {
		operation.Security = []map[string][]string{{registerScheme(schemes, scheme): {}}}
	} else if hasSignIn(request.Auth) {
		left.flag(locales.ImporterExportAuthLeft, request.Name)
	}
	return operation
}

func cmpName(name, fallback string) string {
	if name == "" {
		return fallback
	}
	return name
}

func uniqueOperationID(name string, used map[string]bool) string {
	base := variableName(strings.ReplaceAll(safeStem(name, fallbackStem), " ", "_"))
	for attempt := 1; ; attempt++ {
		candidate := base
		if attempt > 1 {
			candidate = fmt.Sprintf("%s_%d", base, attempt)
		}
		if !used[candidate] {
			used[candidate] = true
			return candidate
		}
	}
}

func openAPIParameters(request workspace.Request, route string) []map[string]any {
	var parameters []map[string]any
	seen := map[string]bool{}
	add := func(location, name string, required bool, example string) {
		identity := location + "\x00" + name
		if location == "header" {
			identity = location + "\x00" + strings.ToLower(name)
		}
		if seen[identity] {
			return
		}
		seen[identity] = true
		parameters = append(parameters, map[string]any{
			"name": name, "in": location, "required": required, "schema": map[string]string{"type": "string"}, "example": example,
		})
	}
	for _, name := range pathParameterNames(route) {
		add("path", name, true, "")
	}
	for _, candidate := range harQuery(request.URL) {
		add("query", candidate.Name, false, candidate.Value)
	}
	for _, candidate := range disabledOnly(readRows(request.QueryParams)) {
		add("query", candidate.Key, false, candidate.Value)
	}
	for _, candidate := range enabledRows(readRows(request.Headers)) {
		if !reservedOpenAPIHeaders[strings.ToLower(candidate.Key)] {
			add("header", candidate.Key, false, candidate.Value)
		}
	}
	return parameters
}

func openAPIBody(request workspace.Request) map[string]any {
	var mime string
	var media map[string]any
	switch {
	case request.Method == methodGraphQL:
		mime, media = engine.DefaultContentTypes[engine.BodyJSON], map[string]any{"example": map[string]string{"query": request.GraphqlQuery}}
	case request.BodyType == engine.BodyJSON || request.BodyType == engine.BodyXML || request.BodyType == engine.BodyText:
		if strings.TrimSpace(request.Body) == "" {
			return nil
		}
		mime = declaredContentType(request)
		media = rawMedia(mime, request)
	case request.BodyType == engine.BodyForm || request.BodyType == engine.BodyMultipart:
		mime = "multipart/form-data"
		if request.BodyType == engine.BodyForm {
			mime = engine.DefaultContentTypes[engine.BodyForm]
		}
		media = formMedia(readRows(request.Body))
	case request.BodyType == engine.BodyBinary:
		if strings.TrimSpace(request.Body) == "" {
			return nil
		}
		mime, media = binaryMime, map[string]any{"schema": map[string]string{"type": "string", "format": "binary"}}
	default:
		return nil
	}
	return map[string]any{"content": map[string]any{mime: media}}
}

func declaredContentType(request workspace.Request) string {
	for _, candidate := range enabledRows(readRows(request.Headers)) {
		if strings.EqualFold(candidate.Key, engine.HeaderContentType) {
			mime, _, _ := strings.Cut(candidate.Value, ";")
			return strings.TrimSpace(mime)
		}
	}
	return engine.DefaultContentTypes[request.BodyType]
}

func rawMedia(mime string, request workspace.Request) map[string]any {
	text := request.Body
	if strings.Contains(mime, "json") {
		text = engine.StripJSONComments(text)
		decoder := json.NewDecoder(strings.NewReader(text))
		decoder.UseNumber()
		var decoded any
		if decoder.Decode(&decoded) == nil && decoded != nil && !decoder.More() {
			return map[string]any{"schema": inferSchema(decoded, 0), "example": json.RawMessage(text)}
		}
	}
	return map[string]any{"schema": map[string]string{"type": "string"}, "example": request.Body}
}

func inferSchema(value any, depth int) map[string]any {
	if depth >= maxInferredDepth || value == nil {
		return map[string]any{}
	}
	switch typed := value.(type) {
	case string:
		return map[string]any{"type": "string"}
	case bool:
		return map[string]any{"type": "boolean"}
	case json.Number:
		if strings.ContainsAny(typed.String(), ".eE") {
			return map[string]any{"type": "number"}
		}
		return map[string]any{"type": "integer"}
	case []any:
		items := map[string]any{}
		if len(typed) > 0 {
			items = inferSchema(typed[0], depth+1)
		}
		return map[string]any{"type": "array", "items": items}
	case map[string]any:
		properties := map[string]any{}
		var required []string
		for name, member := range typed {
			properties[name] = inferSchema(member, depth+1)
			if member != nil && member != "" {
				required = append(required, name)
			}
		}
		schema := map[string]any{"type": "object", "properties": properties}
		if len(required) > 0 {
			slices.Sort(required)
			schema["required"] = required
		}
		return schema
	}
	return map[string]any{}
}

func formMedia(rows []row) map[string]any {
	properties := map[string]any{}
	example := map[string]string{}
	for _, candidate := range enabledRows(rows) {
		property := map[string]string{"type": "string"}
		if candidate.Type == rowTypeFile {
			property["format"] = "binary"
		} else {
			example[candidate.Key] = candidate.Value
		}
		properties[candidate.Key] = property
	}
	return map[string]any{"schema": map[string]any{"type": "object", "properties": properties}, "example": example}
}

func securityScheme(auth engine.Auth) map[string]any {
	switch auth.Type {
	case engine.AuthBasic:
		return map[string]any{"type": "http", "scheme": "basic"}
	case engine.AuthBearer:
		return map[string]any{"type": "http", "scheme": "bearer"}
	case engine.AuthDigest:
		return map[string]any{"type": "http", "scheme": "digest"}
	case engine.AuthAPIKey:
		if auth.Key == "" {
			return nil
		}
		location := "header"
		if auth.In == inQuery {
			location = "query"
		}
		return map[string]any{"type": "apiKey", "in": location, "name": auth.Key}
	}
	return nil
}

func registerScheme(schemes map[string]any, scheme map[string]any) string {
	signature, _ := json.Marshal(scheme)
	base := fmt.Sprint(scheme["scheme"], "Auth")
	if scheme["type"] == "apiKey" {
		base = "apiKeyAuth"
	}
	for attempt := 1; ; attempt++ {
		name := base
		if attempt > 1 {
			name = fmt.Sprintf("%s%d", base, attempt)
		}
		existing, taken := schemes[name]
		if !taken {
			schemes[name] = scheme
			return name
		}
		if encoded, _ := json.Marshal(existing); bytes.Equal(encoded, signature) {
			return name
		}
	}
}
