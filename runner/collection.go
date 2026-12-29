package runner

import (
	"encoding/json"
	"maps"
	"reflect"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/workspace"
)

type Collection struct {
	Requests      []json.RawMessage   `json:"requests"`
	Folders       []Folder            `json:"folders"`
	Environments  []Environment       `json:"environments"`
	Globals       []Environment       `json:"globals"`
	Variables     string              `json:"variables"`
	VariablesMeta string              `json:"variablesMeta"`
	Settings      workspace.Settings  `json:"settings"`
	SharedOrder   bool                `json:"sharedOrder"`
	Flows         []workspace.Flow    `json:"flows,omitempty"`
	DotEnv        map[string]string   `json:"-"`
	Modules       map[string]string   `json:"-"`
	Warnings      []string            `json:"-"`
	Doubts        []string            `json:"-"`
	Files         map[string]string   `json:"-"`
	Network       engine.NetworkFiles `json:"-"`
	Root          string              `json:"-"`
	Normalized    []Request           `json:"-"`
}

type Folder struct {
	ID        string   `json:"id"`
	Name      string   `json:"name"`
	ParentID  string   `json:"parentId"`
	SortOrder int64    `json:"sortOrder"`
	Variables string   `json:"variables"`
	Tags      []string `json:"tags"`
	workspace.Settings
	CollectionVariables     string `json:"collectionVariables"`
	CollectionVariablesMeta string `json:"collectionVariablesMeta"`
}

type Environment = workspace.Environment

type Request struct {
	ID               string         `json:"id"`
	Name             string         `json:"name" redact:"plain"`
	Tags             []string       `json:"tags" redact:"plain"`
	URL              string         `json:"url"`
	Method           string         `json:"method"`
	Headers          string         `json:"headers"`
	Body             string         `json:"body"`
	BodyType         string         `json:"bodyType"`
	QueryParams      string         `json:"queryParams"`
	FolderID         string         `json:"folderId"`
	SortOrder        int64          `json:"sortOrder"`
	GraphqlQuery     string         `json:"graphqlQuery"`
	GraphqlVariables string         `json:"graphqlVariables"`
	Auth             engine.Auth    `json:"auth"`
	Options          engine.Options `json:"options"`
	Extractors       string         `json:"extractors"`
	Assertions       string         `json:"assertions"`
	PreScript        string         `json:"preScript"`
	PostScript       string         `json:"postScript"`
	GrpcMethod       string         `json:"grpcMethod"`
	GrpcMessage      string         `json:"grpcMessage"`
	GrpcProtos       string         `json:"grpcProtos"`
	GrpcImportRoots  string         `json:"grpcImportRoots,omitempty"`
	McpMethod        string         `json:"mcpMethod"`
	McpTool          string         `json:"mcpTool"`
	McpArguments     string         `json:"mcpArguments"`
	SocketProtocol   string         `json:"socketProtocol"`
	SocketMessages   string         `json:"socketMessages"`
	Vars             string         `json:"vars"`
	LinkedTo         string         `json:"linkedTo"`
	LinkProblem      string         `json:"linkProblem,omitempty"`
	Lineage          []Folder       `json:"-"`
}

func (c Collection) SameScopes(other Collection) bool {
	return reflect.DeepEqual(
		[]any{c.Folders, c.Environments, c.Globals, c.Variables, c.VariablesMeta, c.DotEnv},
		[]any{other.Folders, other.Environments, other.Globals, other.Variables, other.VariablesMeta, other.DotEnv},
	) && maps.Equal(signInProviders(c), signInProviders(other))
}
