package importer

import (
	"context"
	"fmt"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
	"github.com/kunalgoesbyken/gostman/locales"
	"go.yaml.in/yaml/v3"
)

const (
	insomniaRequest         = "request"
	insomniaGroup           = "request_group"
	insomniaGrpc            = "grpc_request"
	insomniaSocket          = "websocket_request"
	insomniaSocketPayload   = "websocket_payload"
	insomniaSocketIO        = "socketio_request"
	insomniaSocketIOPayload = "socketio_payload"
	insomniaMcp             = "mcp_request"
	insomniaWorkspace       = "workspace"
	insomniaEnvironment     = "environment"
	insomniaProtoFile       = "proto_file"
	insomniaProtoDirectory  = "proto_directory"
	insomniaSuite           = "unit_test_suite"
	insomniaTest            = "unit_test"
	insomniaSpec            = "api_spec"
	insomniaCookieJar       = "cookie_jar"
	insomniaMock            = "mock"
	insomniaMockRoute       = "mock_route"
	insomniaEnvironmentKind = "environment.insomnia.rest/5"
	insomniaVault           = "__insomnia_vault"
	insomniaVaultRoot       = "vault."
	insomniaStdio           = "stdio"
	insomniaSecretType      = "secret"
	insomniaJSONType        = "json"
	socketIOProtocol        = "socketio"
	socketIOPath            = "/socket.io"
	methodMCP               = "MCP"
	mockBaseVariable        = "{{mockUrl}}"
	maxEnvironmentDepth     = 8
	templateTagOpen         = "{%"
	insomniaVariableRoot    = "_."
	baseEnvironmentName     = "Base Environment"
	mcpCommandPrefix        = "stdio:"
)

var (
	insomniaV5Types = []string{
		"collection.insomnia.rest/5", "spec.insomnia.rest/5", insomniaEnvironmentKind, "mock.insomnia.rest/5", "mcpClient.insomnia/5",
	}
	insomniaRequestKinds = setOf(insomniaRequest, insomniaGrpc, insomniaSocket, insomniaSocketIO, insomniaMcp)
	insomniaKnownKinds   = setOf(insomniaRequest, insomniaGroup, insomniaGrpc, insomniaSocket, insomniaSocketPayload, insomniaSocketIO,
		insomniaSocketIOPayload, insomniaMcp, insomniaWorkspace, insomniaEnvironment, insomniaProtoFile, insomniaProtoDirectory,
		insomniaSuite, insomniaTest, insomniaSpec, insomniaCookieJar, insomniaMock, insomniaMockRoute)
	socketURLSchemes = map[string]string{"http://": "ws://", "https://": "wss://"}
)

type insomniaNode struct {
	fields   map[string]any
	kind     string
	children []*insomniaNode
	payloads []map[string]any
	sortKey  float64
}

type insomniaUnitTest struct {
	suite     string
	name      string
	requestID string
	code      string
}

type insomniaMockServer struct {
	name   string
	url    string
	routes []map[string]any
}

type insomniaSpace struct {
	name         string
	description  string
	global       bool
	nodes        []*insomniaNode
	base         map[string]any
	subs         []map[string]any
	protos       map[string][]protoFile
	tests        []insomniaUnitTest
	spec         string
	specFile     string
	mocks        []insomniaMockServer
	cookies      int
	certificates int
}

func isInsomniaV5(kind string) bool {
	return slices.ContainsFunc(insomniaV5Types, func(prefix string) bool { return strings.HasPrefix(kind, prefix) })
}

func (c *collector) readInsomnia(ctx context.Context, doc document, config Config) {
	root := object(doc.data)
	config = config.readingFile(doc.file)
	for _, space := range c.insomniaSpaces(root, doc.file.Text) {
		name := cleanName(space.name, fileStem(doc.file.Name))
		c.read(name, FormatInsomnia, func() { c.importInsomnia(ctx, config, name, space) })
	}
}

func (c *collector) insomniaSpaces(root map[string]any, source string) []insomniaSpace {
	if isInsomniaV5(text(root["type"])) {
		return []insomniaSpace{insomniaV5(root, source)}
	}
	return c.insomniaV4(root)
}

func (c *collector) insomniaV4(root map[string]any) []insomniaSpace {
	resources := objects(root["resources"])
	byID := map[string]map[string]any{}
	byParent := map[string][]map[string]any{}
	skipped := map[string]int{}
	duplicates := 0
	for _, resource := range resources {
		kind, id, parent := text(resource["_type"]), text(resource["_id"]), text(resource["parentId"])
		switch {
		case !insomniaKnownKinds[kind]:
			skipped[kind]++
		case id == "" || id == parent || byID[id] != nil:
			duplicates++
		default:
			byID[id] = resource
			byParent[parent] = append(byParent[parent], resource)
		}
	}
	c.reportSkippedKinds(skipped)
	c.noteSkipped(duplicates, "items with a repeated or self-referencing id")
	protos := v4Protos(byID, byParent)
	var spaces []insomniaSpace
	for _, workspace := range byParent[""] {
		if text(workspace["_type"]) != insomniaWorkspace {
			continue
		}
		id := text(workspace["_id"])
		space := insomniaSpace{
			name:        text(workspace["name"]),
			description: text(workspace["description"]),
			global:      text(workspace["scope"]) == insomniaEnvironment,
			nodes:       v4Nodes(byParent, id, 0),
			protos:      protos,
		}
		space.base, space.subs = insomniaEnvironments(resources, id)
		for _, child := range byParent[id] {
			space.addV4Child(child, byParent)
		}
		spaces = append(spaces, space)
	}
	return spaces
}

func (space *insomniaSpace) addV4Child(child map[string]any, byParent map[string][]map[string]any) {
	id := text(child["_id"])
	switch text(child["_type"]) {
	case insomniaSuite:
		for _, test := range byParent[id] {
			space.tests = append(space.tests, insomniaUnitTest{suite: text(child["name"]), name: text(test["name"]), requestID: text(test["requestId"]), code: text(test["code"])})
		}
	case insomniaSpec:
		space.spec = text(child["contents"])
	case insomniaMock:
		space.mocks = append(space.mocks, insomniaMockServer{name: text(child["name"]), url: text(child["url"]), routes: byParent[id]})
	case insomniaCookieJar:
		space.cookies += len(list(child["cookies"]))
	}
}

func (c *collector) reportSkippedKinds(skipped map[string]int) {
	for _, kind := range jsonvalue.SortedKeys(skipped) {
		c.skip(locales.ImporterSkipUnsupportedItems, locales.Params{"count": skipped[kind], "kind": kind})
	}
}

func v4Nodes(byParent map[string][]map[string]any, parentID string, depth int) []*insomniaNode {
	if depth > limits.MaxFolderDepth {
		return nil
	}
	var nodes []*insomniaNode
	for _, resource := range byParent[parentID] {
		kind := text(resource["_type"])
		if kind != insomniaGroup && !insomniaRequestKinds[kind] {
			continue
		}
		id := text(resource["_id"])
		node := &insomniaNode{fields: resource, kind: kind, sortKey: sortKeyOf(resource["metaSortKey"])}
		if kind == insomniaGroup {
			node.children = v4Nodes(byParent, id, depth+1)
		}
		for _, payload := range byParent[id] {
			if payloadKind := text(payload["_type"]); payloadKind == insomniaSocketPayload || payloadKind == insomniaSocketIOPayload {
				node.payloads = append(node.payloads, payload)
			}
		}
		nodes = append(nodes, node)
	}
	return nodes
}

func v4Protos(byID map[string]map[string]any, byParent map[string][]map[string]any) map[string][]protoFile {
	sets := map[string][]protoFile{}
	trees := map[string][]protoFile{}
	for id, resource := range byID {
		if text(resource["_type"]) != insomniaProtoFile {
			continue
		}
		top := ""
		for current, depth := resource, 0; depth < limits.MaxFolderDepth; depth++ {
			parent := byID[text(current["parentId"])]
			if parent == nil || text(parent["_type"]) != insomniaProtoDirectory {
				break
			}
			top, current = text(parent["_id"]), parent
		}
		if top == "" {
			sets[id] = []protoFile{{Name: text(resource["name"]), Content: text(resource["protoText"])}}
			continue
		}
		if _, built := trees[top]; !built {
			trees[top] = protoTree(byParent, top, "", 0)
		}
		sets[id] = trees[top]
	}
	return sets
}

func protoTree(byParent map[string][]map[string]any, directoryID, prefix string, depth int) []protoFile {
	if depth > limits.MaxFolderDepth {
		return nil
	}
	var files []protoFile
	for _, child := range byParent[directoryID] {
		switch text(child["_type"]) {
		case insomniaProtoDirectory:
			files = append(files, protoTree(byParent, text(child["_id"]), prefix+text(child["name"])+"/", depth+1)...)
		case insomniaProtoFile:
			files = append(files, protoFile{Name: prefix + text(child["name"]), Content: text(child["protoText"])})
		}
	}
	return files
}

func insomniaEnvironments(resources []map[string]any, workspaceID string) (map[string]any, []map[string]any) {
	var base map[string]any
	for _, resource := range resources {
		if text(resource["_type"]) == insomniaEnvironment && text(resource["parentId"]) == workspaceID {
			base = resource
			break
		}
	}
	if base == nil {
		return nil, nil
	}
	var subs []map[string]any
	for _, resource := range resources {
		if text(resource["_type"]) == insomniaEnvironment && text(resource["parentId"]) == text(base["_id"]) {
			subs = append(subs, resource)
		}
	}
	return base, subs
}

func insomniaV5(root map[string]any, source string) insomniaSpace {
	space := insomniaSpace{
		name:         text(root["name"]),
		description:  text(object(root["meta"])["description"]),
		global:       strings.HasPrefix(text(root["type"]), insomniaEnvironmentKind),
		nodes:        v5Nodes(list(root["collection"]), 0),
		certificates: len(list(root["certificates"])),
		cookies:      len(list(object(root["cookieJar"])["cookies"])),
	}
	if environments := object(root["environments"]); environments != nil {
		space.base = environments
		space.subs = objects(environments["subEnvironments"])
	}
	for _, suite := range objects(root["testSuites"]) {
		for _, test := range objects(suite["tests"]) {
			space.tests = append(space.tests, insomniaUnitTest{suite: text(suite["name"]), name: text(test["name"]), requestID: text(test["requestId"]), code: text(test["code"])})
		}
	}
	space.spec, space.specFile = v5Spec(object(root["spec"]), source)
	if routes := objects(root["routes"]); routes != nil {
		server := object(root["server"])
		space.mocks = []insomniaMockServer{{name: text(root["name"]), url: text(server["url"]), routes: routes}}
	}
	if client := object(root["mcpRequest"]); client != nil {
		space.nodes = append(space.nodes, &insomniaNode{fields: client, kind: insomniaMcp})
	}
	return space
}

func v5Spec(spec map[string]any, source string) (string, string) {
	contents := object(spec["contents"])
	if len(contents) == 0 {
		return text(spec["contents"]), text(spec["file"])
	}
	var ordered any = contents
	if node := mappingChild(mappingChild(documentRoot(source), "spec"), "contents"); node != nil {
		ordered = node
	}
	encoded, err := yaml.Marshal(ordered)
	if err != nil {
		return "", text(spec["file"])
	}
	return string(encoded), ""
}

func documentRoot(source string) *yaml.Node {
	var document yaml.Node
	if yaml.Unmarshal([]byte(source), &document) != nil || len(document.Content) == 0 {
		return nil
	}
	return document.Content[0]
}

func mappingChild(node *yaml.Node, key string) *yaml.Node {
	if node == nil || node.Kind != yaml.MappingNode {
		return nil
	}
	for index := 0; index+1 < len(node.Content); index += 2 {
		if node.Content[index].Value == key {
			return node.Content[index+1]
		}
	}
	return nil
}

func v5Nodes(items []any, depth int) []*insomniaNode {
	if depth > limits.MaxFolderDepth {
		return nil
	}
	var nodes []*insomniaNode
	for _, entry := range objects(items) {
		node := &insomniaNode{fields: entry, kind: v5Kind(entry), sortKey: sortKeyOf(object(entry["meta"])["sortKey"])}
		switch node.kind {
		case insomniaGroup:
			node.children = v5Nodes(list(entry["children"]), depth+1)
		case insomniaSocket, insomniaSocketIO:
			if body := object(entry["body"]); body != nil {
				node.payloads = []map[string]any{body}
			}
		}
		nodes = append(nodes, node)
	}
	return nodes
}

func v5Kind(fields map[string]any) string {
	id := text(object(fields["meta"])["id"])
	body := object(fields["body"])
	switch {
	case fields["method"] != nil:
		return insomniaRequest
	case fields["reflectionApi"] != nil || strings.HasPrefix(id, "greq"):
		return insomniaGrpc
	case fields["url"] == nil:
		return insomniaGroup
	case strings.HasPrefix(id, "socketio-req"), fields["eventListeners"] != nil, object(fields["settings"])["path"] != nil,
		body != nil && (body["eventName"] != nil || body["args"] != nil || body["ack"] != nil):
		return insomniaSocketIO
	}
	return insomniaSocket
}

func sortKeyOf(value any) float64 {
	var key float64
	fmt.Sscan(text(value), &key)
	return key
}
