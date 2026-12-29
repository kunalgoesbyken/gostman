package scan

import (
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/workspace"
)

type kind int

const (
	addressKind kind = iota
	rowsKind
	headersKind
	treeKind
	variablesKind
	textKind
	bodyKind
	examplesKind
)

type field[T any] struct {
	label string
	kind  kind
	text  func(*T) *string
}

var requestFields = []field[workspace.Request]{
	{"url", addressKind, func(r *workspace.Request) *string { return &r.URL }},
	{"header", headersKind, func(r *workspace.Request) *string { return &r.Headers }},
	{"query", rowsKind, func(r *workspace.Request) *string { return &r.QueryParams }},
	{"body", bodyKind, func(r *workspace.Request) *string { return &r.Body }},
	{"graphql query", textKind, func(r *workspace.Request) *string { return &r.GraphqlQuery }},
	{graphqlVariables, treeKind, func(r *workspace.Request) *string { return &r.GraphqlVariables }},
	{grpcMessage, treeKind, func(r *workspace.Request) *string { return &r.GrpcMessage }},
	{mcpArguments, treeKind, func(r *workspace.Request) *string { return &r.McpArguments }},
	{socketMessages, treeKind, func(r *workspace.Request) *string { return &r.SocketMessages }},
	{socketAuth, treeKind, func(r *workspace.Request) *string { return &r.Options.SocketIOAuth }},
	{proxyLabel, addressKind, func(r *workspace.Request) *string { return &r.Options.Proxy.URL }},
	{"request variable", variablesKind, func(r *workspace.Request) *string { return &r.Vars }},
	{"extractors", treeKind, func(r *workspace.Request) *string { return &r.Extractors }},
	{"assertions", treeKind, func(r *workspace.Request) *string { return &r.Assertions }},
	{"examples", examplesKind, func(r *workspace.Request) *string { return &r.Examples }},
	{"pre-request script", textKind, func(r *workspace.Request) *string { return &r.PreScript }},
	{"post-response script", textKind, func(r *workspace.Request) *string { return &r.PostScript }},
	{"description", textKind, func(r *workspace.Request) *string { return &r.Description }},
	{"notes", textKind, func(r *workspace.Request) *string { return &r.Notes }},
}

var settingsFields = []field[workspace.Settings]{
	{"header", headersKind, func(s *workspace.Settings) *string { return &s.Headers }},
	{proxyLabel, addressKind, func(s *workspace.Settings) *string { return &s.Proxy.URL }},
	{"assertions", treeKind, func(s *workspace.Settings) *string { return &s.Assertions }},
	{"pre-request script", textKind, func(s *workspace.Settings) *string { return &s.PreScript }},
	{"post-response script", textKind, func(s *workspace.Settings) *string { return &s.PostScript }},
	{"description", textKind, func(s *workspace.Settings) *string { return &s.Description }},
	{"notes", textKind, func(s *workspace.Settings) *string { return &s.Notes }},
}

var folderFields = []field[workspace.Folder]{
	{variableLabel, variablesKind, func(f *workspace.Folder) *string { return &f.Variables }},
	{collectionVariableLabel, variablesKind, func(f *workspace.Folder) *string { return &f.CollectionVariables }},
}

func (s *scanner) field(at site, label string, kind kind, value, bodyType string) {
	switch kind {
	case addressKind:
		s.address(at, label, value)
	case rowsKind:
		s.rows(at, label, value, named)
	case headersKind:
		s.rows(at, label, value, namedHeader)
	case treeKind:
		s.structured(at, label, value)
	case variablesKind:
		s.variables(at, label, value)
	case textKind:
		s.examine(at, label, value, nil)
	case bodyKind:
		s.body(at, bodyType, value)
	case examplesKind:
		if !s.options.SkipExamples {
			s.examples(at, value)
		}
	}
}

func concealField(kind kind, value, bodyType string, forced map[string]bool) string {
	switch kind {
	case addressKind:
		return concealURL(value)
	case textKind:
		return concealTokens(value)
	case bodyKind:
		if bodyType == engine.BodyBinary {
			return value
		}
	}
	return concealJSON(value, forced)
}

func scanFields[T any](s *scanner, at site, owner T, fields []field[T], bodyType string) {
	for _, entry := range fields {
		s.field(at, entry.label, entry.kind, *entry.text(&owner), bodyType)
	}
}

func concealFields[T any](owner *T, fields []field[T], bodyType string, forced map[string]bool) {
	for _, entry := range fields {
		text := entry.text(owner)
		*text = concealField(entry.kind, *text, bodyType, forced)
	}
}
