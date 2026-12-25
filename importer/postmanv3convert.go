package importer

import (
	"sort"
	"strings"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
	"github.com/kunalgoesbyken/gostman/locales"
)

const (
	v3BodyNone     = "none"
	v3BodyFile     = "file"
	v3BodyFormdata = "formdata"
	v3GraphQL      = "graphql"
	v3BodyRaw      = "raw"
)

var v3Listens = map[string]string{
	"beforeRequest":         listenPreRequest,
	"http:beforeRequest":    listenPreRequest,
	"beforeQuery":           listenPreRequest,
	"graphql:beforeQuery":   listenPreRequest,
	"afterResponse":         listenTest,
	"http:afterResponse":    listenTest,
	"graphql:afterResponse": listenTest,
}

func v3Entries(value any) []any {
	if listed := list(value); listed != nil {
		return listed
	}
	fields := object(value)
	entries := make([]any, 0, len(fields))
	for _, key := range jsonvalue.SortedKeys(fields) {
		entries = append(entries, map[string]any{"key": key, "value": fields[key]})
	}
	return entries
}

func (c *collector) v3Scope(node map[string]any, owner string) map[string]any {
	scope := map[string]any{"description": node["description"]}
	if auth := c.v3Auth(node["auth"], owner); auth != nil {
		scope["auth"] = auth
	}
	if events := c.v3Events(node["scripts"], owner); len(events) > 0 {
		scope["event"] = events
	}
	if variables := c.v3Variables(node["variables"], owner); len(variables) > 0 {
		scope["variable"] = variables
	}
	return scope
}

func (c *collector) v3Auth(value any, owner string) map[string]any {
	sets := list(value)
	if sets == nil {
		return v3AuthFields(object(value))
	}
	var chosen map[string]any
	ruled := false
	for _, set := range objects(sets) {
		switch {
		case len(list(set["rules"])) > 0 || len(object(set["rules"])) > 0:
			ruled = true
		case chosen == nil:
			chosen = set
		}
	}
	if ruled {
		c.flag(locales.ImporterPostmanV3AuthRules, owner)
	}
	return v3AuthFields(chosen)
}

func v3AuthFields(auth map[string]any) map[string]any {
	kind := text(auth["type"])
	if kind == "" {
		return nil
	}
	return map[string]any{"type": kind, kind: auth["credentials"]}
}

func (c *collector) v3Events(scripts any, owner string) []any {
	var events []any
	for _, script := range objects(scripts) {
		listen, known := v3Listens[text(script["type"])]
		if !known {
			continue
		}
		if len(object(script["packages"])) > 0 {
			c.flagUnique(locales.ImporterPostmanV3Packages, owner)
		}
		events = append(events, map[string]any{"listen": listen, "script": map[string]any{"exec": text(script["code"])}})
	}
	return events
}

func (c *collector) v3Variables(value any, owner string) []any {
	var variables []any
	for _, entry := range objects(v3Entries(value)) {
		variable := map[string]any{"key": entry["key"], "value": entry["value"], "disabled": entry["disabled"]}
		if flag(entry["secret"]) {
			variable["type"] = postmanSecretType
		}
		if entry["source"] != nil {
			c.flagUnique(locales.ImporterPostmanV3Vault, owner+"/"+text(entry["key"]))
		}
		variables = append(variables, variable)
	}
	return variables
}

func v3URL(item map[string]any) map[string]any {
	address := map[string]any{"raw": text(item["url"])}
	if query := v3Entries(item["queryParams"]); len(query) > 0 {
		address["query"] = query
	}
	if variables := v3Entries(item["pathVariables"]); len(variables) > 0 {
		address["variable"] = variables
	}
	return address
}

func (c *collector) v3Request(item map[string]any, name string, responses []any) map[string]any {
	protocol := strings.TrimSuffix(text(item[v3KindKey]), v3RequestSuffix)
	if !v3Readable[protocol] {
		c.flag(locales.ImporterPostmanV3Kind, name)
		return nil
	}
	request := map[string]any{
		"method":      text(item["method"]),
		"description": item["description"],
		"header":      v3Entries(item["headers"]),
		"url":         v3URL(item),
	}
	if auth := c.v3Auth(item["auth"], name); auth != nil {
		request["auth"] = auth
	}
	if protocol == v3GraphQL {
		request["body"] = c.v3GraphQLBody(item, name)
	} else {
		request["body"] = c.v3Body(object(item["body"]), name)
	}
	return map[string]any{
		"name":                    name,
		"request":                 request,
		"event":                   c.v3Events(item["scripts"], name),
		"response":                responses,
		"protocolProfileBehavior": item["settings"],
	}
}

func (c *collector) v3GraphQLBody(source map[string]any, name string) map[string]any {
	if source["operationName"] != nil {
		c.flagUnique(locales.ImporterPostmanV3Operation, name)
	}
	return map[string]any{"mode": v3GraphQL, v3GraphQL: map[string]any{"query": source["query"], "variables": source["variables"]}}
}

func (c *collector) v3Body(body map[string]any, name string) map[string]any {
	content := body["content"]
	switch kind := text(body["type"]); kind {
	case "", v3BodyNone:
		return nil
	case v3Urlencoded:
		return map[string]any{"mode": v3Urlencoded, v3Urlencoded: v3Entries(content)}
	case v3BodyFormdata:
		return map[string]any{"mode": v3BodyFormdata, v3BodyFormdata: v3Parts(content)}
	case v3BodyFile:
		return map[string]any{"mode": v3BodyFile}
	case v3GraphQL:
		return c.v3GraphQLBody(object(content), name)
	default:
		return map[string]any{"mode": v3BodyRaw, v3BodyRaw: text(content), "options": map[string]any{"raw": map[string]any{"language": kind}}}
	}
}

func v3Parts(content any) []any {
	var parts []any
	for _, entry := range objects(content) {
		part := map[string]any{}
		for key, value := range entry {
			part[key] = value
		}
		if sources := list(entry["src"]); sources != nil {
			part["src"] = ""
			if len(sources) > 0 {
				part["src"] = sources[0]
			}
		}
		parts = append(parts, part)
	}
	return parts
}

func (c *collector) v3Responses(docs []document) []any {
	var entries []v3Entry
	for _, doc := range docs {
		example := object(doc.data)
		if text(example["name"]) == "" {
			example = withName(example, strings.TrimSuffix(fileStem(doc.file.Name), v3ExampleStemTail))
		}
		entries = append(entries, v3Entry{name: doc.file.Name, item: example}.ordered(example))
	}
	return v3Saved(entries)
}

func withName(example map[string]any, name string) map[string]any {
	named := make(map[string]any, len(example)+1)
	for key, value := range example {
		named[key] = value
	}
	named["name"] = name
	return named
}

func v3Saved(entries []v3Entry) []any {
	sort.SliceStable(entries, func(a, b int) bool { return entries[a].before(entries[b]) })
	var responses []any
	for _, entry := range entries {
		example := entry.item
		response := object(example["response"])
		saved := map[string]any{"name": example["name"], "code": response["statusCode"], "header": v3Entries(response["headers"])}
		if body := object(response["body"]); body != nil {
			saved["body"], saved["_postman_previewlanguage"] = body["content"], body["type"]
		}
		if graphql := object(response["http"]); graphql != nil {
			status, _, _ := strings.Cut(strings.TrimSpace(text(graphql["status"])), " ")
			saved["code"], saved["header"], saved["body"] = status, v3Entries(graphql["headers"]), graphql["body"]
		}
		responses = append(responses, saved)
	}
	return responses
}

func (c *collector) readPostmanV3Document(doc document) {
	root := object(doc.data)
	name := firstOf(strings.TrimSpace(text(root["name"])), v3Fallback)
	collection := c.v3Scope(root, name)
	collection["info"] = map[string]any{"name": name, "description": root["description"]}
	collection["item"] = c.v3Items(root["items"], 0)
	c.readPostmanCollection(document{file: doc.file, data: collection})
}

func (c *collector) v3Items(source any, depth int) []any {
	items := []any{}
	if depth >= limits.MaxFolderDepth {
		c.warnDepth()
		return items
	}
	for _, entry := range objects(source) {
		name := text(entry["name"])
		if text(entry[v3KindKey]) == v3CollectionKind {
			folder := c.v3Scope(entry, name)
			folder["name"] = name
			folder["item"] = c.v3Items(entry["items"], depth+1)
			items = append(items, folder)
			continue
		}
		var saved []v3Entry
		for _, example := range objects(entry["examples"]) {
			saved = append(saved, v3Entry{item: example}.ordered(example))
		}
		if request := c.v3Request(entry, name, v3Saved(saved)); request != nil {
			items = append(items, request)
		}
	}
	return items
}

func (c *collector) readPostmanV3Environment(doc document) {
	root := object(doc.data)
	var values []any
	for _, entry := range objects(root["values"]) {
		value := map[string]any{"key": entry["key"], "value": entry["value"], "enabled": entry["enabled"], "type": entry["type"]}
		if flag(entry["secret"]) {
			value["type"] = postmanSecretType
		}
		values = append(values, value)
	}
	if len(values) == 0 {
		return
	}
	scope := map[string]any{"name": text(root["name"]), "values": values}
	if strings.HasSuffix(strings.ToLower(fileStem(doc.file.Name)), v3GlobalsTail) {
		scope["_postman_variable_scope"] = postmanGlobals
	}
	c.readPostmanEnvironment(document{file: doc.file, data: scope})
}
