package importer

import (
	"cmp"
	"encoding/json"
	"path"
	"slices"
	"sort"
	"strings"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
	"github.com/kunalgoesbyken/gostman/yamlvalue"
	"go.yaml.in/yaml/v3"
)

const (
	v3KindKey         = "$kind"
	v3CollectionKind  = "collection"
	v3RequestSuffix   = "-request"
	v3ExampleSuffix   = "-example"
	v3MessageSuffix   = "-message"
	v3ResourcesFolder = ".resources"
	v3ResourcesSuffix = ".resources"
	v3ExamplesFolder  = "examples"
	v3RequestStemTail = ".request"
	v3ExampleStemTail = ".example"
	v3EnvironmentTail = ".environment"
	v3GlobalsTail     = ".globals"
	v3Fallback        = "Postman collection"
	v3Urlencoded      = "urlencoded"
	rootFolder        = "."
)

var (
	v3MaxPathDepth = limits.MaxFolderDepth + 8
	v3Protocols    = setOf("http", "graphql", "grpc", "websocket", "socket.io", "mqtt", "kafka", "mcp", "llm", "data")
	v3EntryKeys    = setOf("headers", "queryParams", "pathVariables", "variables", "credentials")
	v3Readable     = setOf("http", "graphql")
	v3Extensions   = setOf(".yaml", ".yml", ".json")
	v3ResourceEnd  = []string{v3ExampleSuffix, v3MessageSuffix}
)

func postmanV3Kind(name string, data any) string {
	root := object(data)
	kind := text(root[v3KindKey])
	if kind == v3CollectionKind {
		if _, nested := root["items"]; nested {
			return kindPostmanV3Collection
		}
		return kindPostmanV3Definition
	}
	if protocol, found := strings.CutSuffix(kind, v3RequestSuffix); found && v3Protocols[protocol] {
		return kindPostmanV3Request
	}
	for _, suffix := range v3ResourceEnd {
		if protocol, found := strings.CutSuffix(kind, suffix); found && v3Protocols[protocol] {
			return kindPostmanV3Resource
		}
	}
	if isPostmanV3Environment(name, root) {
		return kindPostmanV3Environment
	}
	return kindUnknown
}

func isPostmanV3Environment(name string, root map[string]any) bool {
	stem := strings.ToLower(fileStem(name))
	named := strings.HasSuffix(stem, v3EnvironmentTail) || strings.HasSuffix(stem, v3GlobalsTail)
	_, listed := root["values"].([]any)
	return named && v3Extensions[strings.ToLower(path.Ext(name))] && listed && text(root["name"]) != ""
}

func isPostmanV3(kind string) bool {
	switch kind {
	case kindPostmanV3Collection, kindPostmanV3Definition, kindPostmanV3Request, kindPostmanV3Resource, kindPostmanV3Environment:
		return true
	}
	return false
}

func orderedPostmanV3(kind string, data any, source string) any {
	if !isPostmanV3(kind) || source[0] == '{' || source[0] == '[' {
		return data
	}
	ordered, err := yamlvalue.DecodeEntries([]byte(source), v3Listed)
	if err != nil {
		return data
	}
	return ordered
}

func v3Listed(owner *yaml.Node, key string) bool {
	if v3EntryKeys[key] {
		return true
	}
	if key != "content" {
		return false
	}
	for index := 0; index+1 < len(owner.Content); index += 2 {
		if owner.Content[index].Value == "type" {
			return owner.Content[index+1].Value == v3Urlencoded
		}
	}
	return false
}

type v3Tree struct {
	c           *collector
	root        string
	definitions map[string]map[string]any
	requests    map[string][]document
	examples    map[string][]document
	children    map[string][]string
}

type v3Entry struct {
	order  float64
	ranked bool
	name   string
	item   map[string]any
}

func (c *collector) readPostmanV3(docs []document) {
	definitions := map[string]map[string]any{}
	requests := map[string][]document{}
	examples := map[string][]document{}
	dirs := map[string]bool{}
	for _, doc := range c.safeDocuments(docs) {
		dir := path.Dir(doc.file.Name)
		if strings.Count(dir, "/") > v3MaxPathDepth {
			c.warnDepth()
			continue
		}
		switch {
		case doc.kind == kindPostmanV3Definition:
			owner := dir
			if path.Base(dir) == v3ResourcesFolder {
				owner = path.Dir(dir)
			}
			definitions[owner] = object(doc.data)
			dirs[owner] = true
		case doc.kind == kindPostmanV3Request && !inResources(dir):
			requests[dir] = append(requests[dir], doc)
			dirs[dir] = true
		case doc.kind == kindPostmanV3Resource:
			examples[dir] = append(examples[dir], doc)
		}
	}
	for _, root := range v3Roots(dirs, definitions) {
		tree := &v3Tree{c: c, root: root, definitions: definitions, requests: requests, examples: examples, children: childDirs(dirs, root)}
		c.readPostmanCollection(document{file: File{Name: root}, data: tree.collection()})
	}
}

func inResources(dir string) bool {
	return slices.Contains(strings.Split(dir, "/"), v3ResourcesFolder)
}

func hasAncestor(set map[string]bool, dir string) bool {
	for parent := path.Dir(dir); parent != dir; dir, parent = parent, path.Dir(parent) {
		if set[parent] {
			return true
		}
	}
	return false
}

func v3Roots(dirs map[string]bool, definitions map[string]map[string]any) []string {
	candidates := map[string]bool{}
	for _, dir := range jsonvalue.SortedKeys(dirs) {
		if hasAncestor(dirs, dir) {
			continue
		}
		if _, folder := definitions[dir]["order"]; folder && dir != rootFolder {
			dir = path.Dir(dir)
		}
		candidates[dir] = true
	}
	var roots []string
	for _, dir := range jsonvalue.SortedKeys(candidates) {
		if !hasAncestor(candidates, dir) {
			roots = append(roots, dir)
		}
	}
	return roots
}

func childDirs(dirs map[string]bool, root string) map[string][]string {
	seen := map[string]map[string]bool{}
	for dir := range dirs {
		for current := dir; current != root && within(root, current); current = path.Dir(current) {
			parent := path.Dir(current)
			if seen[parent] == nil {
				seen[parent] = map[string]bool{}
			}
			seen[parent][current] = true
		}
	}
	children := make(map[string][]string, len(seen))
	for parent, found := range seen {
		children[parent] = jsonvalue.SortedKeys(found)
	}
	return children
}

func within(root, location string) bool {
	if root == rootFolder {
		return location != ".." && !strings.HasPrefix(location, "../") && !path.IsAbs(location)
	}
	return strings.HasPrefix(location, root+"/")
}

func (t *v3Tree) collection() map[string]any {
	definition := t.definitions[t.root]
	name := cmp.Or(strings.TrimSpace(text(definition["name"])), baseOfRoot(t.root), v3Fallback)
	collection := t.c.v3Scope(definition, name)
	collection["info"] = map[string]any{"name": name, "description": definition["description"]}
	collection["item"] = t.items(t.root, 0)
	return collection
}

func baseOfRoot(root string) string {
	if root == rootFolder {
		return ""
	}
	return path.Base(root)
}

func (t *v3Tree) items(dir string, depth int) []any {
	if depth >= limits.MaxFolderDepth {
		t.c.warnDepth()
		return []any{}
	}
	var entries []v3Entry
	for _, doc := range t.requests[dir] {
		data := object(doc.data)
		name := cmp.Or(strings.TrimSpace(text(data["name"])), requestStem(doc.file.Name))
		item := t.c.v3Request(data, name, t.c.v3Responses(t.exampleDocs(dir, doc, data)))
		if item == nil {
			continue
		}
		entries = append(entries, v3Entry{name: path.Base(doc.file.Name), item: item}.ordered(data))
	}
	for _, child := range t.children[dir] {
		definition := t.definitions[child]
		name := cmp.Or(strings.TrimSpace(text(definition["name"])), path.Base(child))
		folder := t.c.v3Scope(definition, name)
		folder["name"] = name
		folder["item"] = t.items(child, depth+1)
		entries = append(entries, v3Entry{name: path.Base(child), item: folder}.ordered(definition))
	}
	sort.SliceStable(entries, func(a, b int) bool { return entries[a].before(entries[b]) })
	items := make([]any, len(entries))
	for index, entry := range entries {
		items[index] = entry.item
	}
	return items
}

func (e v3Entry) ordered(node map[string]any) v3Entry {
	e.order, e.ranked = v3Order(node)
	return e
}

func (e v3Entry) before(other v3Entry) bool {
	switch {
	case e.ranked && other.ranked && e.order != other.order:
		return e.order < other.order
	case e.ranked != other.ranked:
		return e.ranked
	}
	return e.name < other.name
}

func v3Order(node map[string]any) (float64, bool) {
	switch typed := node["order"].(type) {
	case int:
		return float64(typed), true
	case int64:
		return float64(typed), true
	case float64:
		return typed, true
	case json.Number:
		number, err := typed.Float64()
		return number, err == nil
	}
	return 0, false
}

func requestStem(name string) string {
	return strings.TrimSuffix(fileStem(name), v3RequestStemTail)
}

func (t *v3Tree) exampleDocs(dir string, request document, data map[string]any) []document {
	location := path.Join(dir, v3ResourcesFolder, requestStem(request.file.Name)+v3ResourcesSuffix, v3ExamplesFolder)
	if declared := text(data[v3ExamplesFolder]); declared != "" && !strings.Contains(declared, `\`) {
		if resolved := path.Join(dir, declared); within(t.root, resolved) {
			location = resolved
		}
	}
	var found []document
	for _, doc := range t.examples[location] {
		if kind := text(object(doc.data)[v3KindKey]); strings.HasSuffix(kind, v3ExampleSuffix) {
			found = append(found, doc)
		}
	}
	delete(t.examples, location)
	return found
}
