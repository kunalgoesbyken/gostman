package importer

import (
	"cmp"
	"encoding/json"
	"strings"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/har"
	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const unknownMime = "x-unknown"

func exportHAR(collection workspace.Collection, left *flagSet) ([]File, error) {
	started := time.Now().UTC().Format(time.RFC3339)
	entries := []har.Entry{}
	for _, request := range orderedRequests(collection) {
		entries = append(entries, harEntryOf(request, started, left))
	}
	document := map[string]any{"log": map[string]any{
		"version": har.Version,
		"creator": map[string]string{"name": exportName, "version": "1"},
		"entries": entries,
	}}
	encoded, err := json.MarshalIndent(document, "", "  ")
	if err != nil {
		return nil, err
	}
	return []File{{Name: "requests.har", Text: string(encoded) + "\n"}}, nil
}

func harEntryOf(request workspace.Request, started string, left *flagSet) har.Entry {
	method := request.Method
	if method == methodGraphQL {
		method = "POST"
	}
	signed, address, note := authorization(request.Auth, enabledRows(readRows(request.Headers)), request.URL, standardCredentials)
	if note != "" {
		left.flag(locales.ImporterExportAuthLeft, request.Name)
	}
	headers := harPairs(signed)
	post := harPostOf(request)
	if post != nil && !hasHeader(headers, "content-type") {
		headers = append(headers, har.Pair{Name: "Content-Type", Value: post.MimeType})
	}
	return har.Entry{
		StartedDateTime: started,
		Request: har.Request{
			Method: method, URL: address, HTTPVersion: har.HTTPVersion, Cookies: []har.Pair{}, Headers: headers,
			QueryString: harQuery(address), PostData: post, HeadersSize: -1, BodySize: -1,
		},
		Response: har.Response{
			HTTPVersion: har.HTTPVersion, Cookies: []har.Pair{}, Headers: []har.Pair{},
			Content: har.Content{MimeType: unknownMime}, HeadersSize: -1, BodySize: -1,
		},
	}
}

func hasHeader(headers []har.Pair, name string) bool {
	for _, header := range headers {
		if strings.EqualFold(header.Name, name) {
			return true
		}
	}
	return false
}

func harPairs(rows []row) []har.Pair {
	pairs := make([]har.Pair, len(rows))
	for index, candidate := range rows {
		pairs[index] = har.Pair{Name: candidate.Key, Value: candidate.Value}
	}
	return pairs
}

func harQuery(address string) []har.Pair {
	_, query, found := strings.Cut(address, "?")
	pairs := []har.Pair{}
	if !found {
		return pairs
	}
	query, _, _ = strings.Cut(query, "#")
	for _, part := range strings.Split(query, "&") {
		if part == "" {
			continue
		}
		name, value, _ := strings.Cut(part, "=")
		pairs = append(pairs, har.Pair{Name: name, Value: value})
	}
	return pairs
}

func harPostOf(request workspace.Request) *har.Post {
	if request.Method == methodGraphQL {
		payload := `{"query":` + quoteJSON(request.GraphqlQuery)
		if strings.TrimSpace(request.GraphqlVariables) != "" {
			payload += `,"variables":` + request.GraphqlVariables
		}
		return &har.Post{MimeType: engine.DefaultContentTypes[engine.BodyJSON], Text: payload + "}"}
	}
	switch request.BodyType {
	case engine.BodyJSON, engine.BodyText, engine.BodyXML:
		if strings.TrimSpace(request.Body) == "" {
			return nil
		}
		return &har.Post{MimeType: engine.DefaultContentTypes[request.BodyType], Text: request.Body}
	case engine.BodyForm:
		return &har.Post{MimeType: engine.DefaultContentTypes[engine.BodyForm], Params: harParamsOf(readRows(request.Body))}
	case engine.BodyMultipart:
		return &har.Post{MimeType: "multipart/form-data", Params: harParamsOf(readRows(request.Body))}
	}
	return nil
}

func harParamsOf(rows []row) []har.Param {
	params := []har.Param{}
	for _, candidate := range enabledRows(rows) {
		param := har.Param{Name: candidate.Key, Value: candidate.Value}
		if candidate.Type == rowTypeFile {
			param = har.Param{Name: candidate.Key, FileName: cmp.Or(candidate.FileName, fallbackFileName), ContentType: candidate.ContentType}
		}
		params = append(params, param)
	}
	return params
}
