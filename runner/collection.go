package runner

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/importer"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const byteOrderMark = "\xef\xbb\xbf"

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

type Environment struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Variables string `json:"variables"`
	Extends   string `json:"extends"`
	Meta      string `json:"meta"`
	FolderID  string `json:"folderId"`
	Protected bool   `json:"protected"`
}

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

type exportFile struct {
	Gostman *exportedCollection `json:"gostman"`
}

type exportedCollection struct {
	Collection
	Variables json.RawMessage `json:"variables"`
}

func Load(path string) (Collection, error) {
	if isDirectory(path) {
		if isBrunoCollection(path) && !workspace.IsWorkspace(path) {
			return loadBruno(path)
		}
		return loadWorkspace(path)
	}
	content, err := ReadText(path)
	if err != nil {
		return Collection{}, fmt.Errorf("cannot read the collection: %w", err)
	}
	var file exportFile
	if err := json.Unmarshal(content, &file); err != nil {
		return Collection{}, notAnExport(path, content, err)
	}
	if file.Gostman == nil {
		return Collection{}, notAnExport(path, content, errors.New("it has no \"gostman\" object"))
	}
	collection := file.Gostman.Collection
	collection.Variables, err = exportedVariables(file.Gostman.Variables)
	if err != nil {
		return Collection{}, fmt.Errorf("%s is not a Gostman export: %w", path, err)
	}
	return collection, nil
}

func notAnExport(path string, content []byte, reason error) error {
	if format := importer.Recognize(filepath.Base(path), string(content)); format != "" && format != importer.FormatGostman {
		return fmt.Errorf("%s is in the %s format, not a Gostman export. Run gostman import %s --out <folder> first, then use that folder", path, format, quotedPath(path))
	}
	return fmt.Errorf("%s is not a Gostman export: %w", path, reason)
}

func quotedPath(path string) string {
	if strings.ContainsAny(path, " \t") {
		return strconv.Quote(path)
	}
	return path
}

func exportedVariables(raw json.RawMessage) (string, error) {
	var text string
	if json.Unmarshal(raw, &text) == nil {
		return text, nil
	}
	trimmed := bytes.TrimSpace(raw)
	switch {
	case len(trimmed) == 0, string(trimmed) == "null":
		return "", nil
	case trimmed[0] != '{':
		return "", errors.New("\"variables\" must be an object")
	}
	return string(trimmed), nil
}
