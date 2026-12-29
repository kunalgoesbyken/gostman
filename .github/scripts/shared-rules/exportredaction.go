package main

import (
	"encoding/json"

	"github.com/kunalgoesbyken/gostman/importer"
	"github.com/kunalgoesbyken/gostman/workspace"
)

type redactedRequest struct {
	Name             string `json:"name"`
	URL              string `json:"url"`
	Headers          string `json:"headers"`
	QueryParams      string `json:"queryParams"`
	Vars             string `json:"vars"`
	Body             string `json:"body"`
	GraphqlQuery     string `json:"graphqlQuery"`
	GraphqlVariables string `json:"graphqlVariables"`
	Examples         string `json:"examples"`
	Auth             any    `json:"auth"`
	OAuthParams      string `json:"oauthParams"`
}

type redactedFolder struct {
	Name                string `json:"name"`
	Variables           string `json:"variables"`
	CollectionVariables string `json:"collectionVariables"`
	Headers             string `json:"headers"`
	Auth                any    `json:"auth"`
}

func asTree(value any) (any, error) {
	encoded, err := json.Marshal(value)
	if err != nil {
		return nil, err
	}
	var tree any
	err = json.Unmarshal(encoded, &tree)
	return tree, err
}

func nonNil(names []string) []string {
	if names == nil {
		return []string{}
	}
	return names
}

func init() {
	families["exportRedaction"] = func(raw json.RawMessage) (any, error) {
		var input struct {
			Collection workspace.Collection `json:"collection"`
		}
		if err := json.Unmarshal(raw, &input); err != nil {
			return nil, err
		}
		redacted, names, blanked, unchecked := importer.RedactSecrets(input.Collection)
		requests := make([]redactedRequest, 0, len(redacted.Requests))
		for _, request := range redacted.Requests {
			auth, err := asTree(request.Auth)
			if err != nil {
				return nil, err
			}
			requests = append(requests, redactedRequest{
				Name: request.Name, URL: request.URL, Headers: request.Headers, QueryParams: request.QueryParams, Vars: request.Vars,
				Body: request.Body, GraphqlQuery: request.GraphqlQuery, GraphqlVariables: request.GraphqlVariables, Examples: request.Examples,
				Auth: auth, OAuthParams: request.Auth.OAuth2.Params,
			})
		}
		folders := make([]redactedFolder, 0, len(redacted.Folders))
		for _, folder := range redacted.Folders {
			auth, err := asTree(folder.Auth)
			if err != nil {
				return nil, err
			}
			folders = append(folders, redactedFolder{Name: folder.Name, Variables: folder.Variables, CollectionVariables: folder.CollectionVariables, Headers: folder.Headers, Auth: auth})
		}
		var collectionVariables any
		if err := json.Unmarshal([]byte(redacted.Variables), &collectionVariables); err != nil {
			collectionVariables = redacted.Variables
		}
		return map[string]any{"requests": requests, "folders": folders, "variables": collectionVariables, "placeholders": nonNil(names), "blanked": nonNil(blanked), "unchecked": nonNil(unchecked)}, nil
	}
}
