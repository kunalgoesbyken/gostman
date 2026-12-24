package importer

import (
	"bytes"
	"encoding/json"
	"regexp"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/engine/fallback"
	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/workspace"
)

var placeholderPattern = regexp.MustCompile(`{{([^}]+)}}`)

type fallbackExport struct {
	defined map[string]bool
	inlined []string
	kept    []string
}

func WithoutFallbacks(collection workspace.Collection) (workspace.Collection, Report) {
	if !holdsFallback(collection) {
		return collection, Report{}
	}
	export := &fallbackExport{defined: definedVariables(collection)}
	requests := rewriteTexts(collection.Requests, export.rewrite)
	for index := range requests {
		requests[index].PreScript, requests[index].PostScript = collection.Requests[index].PreScript, collection.Requests[index].PostScript
	}
	folders := rewriteTexts(collection.Folders, export.rewrite)
	for index := range folders {
		folders[index].Settings.PreScript, folders[index].Settings.PostScript = collection.Folders[index].Settings.PreScript, collection.Folders[index].Settings.PostScript
	}
	settings := rewriteTexts(collection.Settings, export.rewrite)
	settings.PreScript, settings.PostScript = collection.Settings.PreScript, collection.Settings.PostScript
	collection.Requests, collection.Folders, collection.Settings = requests, folders, settings
	collection.Environments = rewriteTexts(collection.Environments, export.rewrite)
	collection.Variables = export.rewrite(collection.Variables)
	return collection, export.report()
}

func holdsFallback(collection workspace.Collection) bool {
	encoded, err := json.Marshal(struct {
		Requests     []workspace.Request
		Folders      []workspace.Folder
		Environments []workspace.Environment
		Settings     workspace.Settings
		Variables    string
	}{collection.Requests, collection.Folders, collection.Environments, collection.Settings, collection.Variables})
	return err == nil && bytes.Contains(encoded, []byte(fallback.Separator))
}

func (e *fallbackExport) report() Report {
	var report Report
	if len(e.inlined) > 0 {
		report.Notes = append(report.Notes, locales.New(locales.ImporterExportFallbackInlined, locales.Params{"names": listNames(e.inlined), "count": len(e.inlined)}).String())
	}
	if len(e.kept) > 0 {
		report.Warnings = append(report.Warnings, locales.New(locales.ImporterExportFallbackDropped, locales.Params{"names": listNames(e.kept), "count": len(e.kept)}).String())
	}
	return report
}

func (e *fallbackExport) rewrite(text string) string {
	if !strings.Contains(text, fallback.Separator) {
		return text
	}
	return placeholderPattern.ReplaceAllStringFunc(text, e.placeholder)
}

func (e *fallbackExport) placeholder(match string) string {
	inner := match[len(variableOpen) : len(match)-len(variableClose)]
	source := engine.UnencodedName(strings.TrimSpace(inner))
	variable, value, found := fallback.Split(source)
	if !found {
		return match
	}
	if source == strings.TrimSpace(inner) && !e.defined[variable] {
		e.inlined = appendUnique(e.inlined, variable)
		return value
	}
	e.kept = appendUnique(e.kept, variable)
	return variableOpen + strings.Replace(strings.TrimSpace(inner), source, variable, 1) + variableClose
}

func definedVariables(collection workspace.Collection) map[string]bool {
	defined := map[string]bool{}
	sources := collectionVariableSources(collection)
	for _, folder := range collection.Folders {
		sources = append(sources, folder.CollectionVariables)
	}
	for _, source := range sources {
		var values map[string]json.RawMessage
		_ = json.Unmarshal([]byte(source), &values)
		for name := range values {
			defined[name] = true
		}
	}
	for _, request := range collection.Requests {
		for _, entry := range readRows(request.Vars) {
			defined[entry.Key] = true
		}
	}
	return defined
}

func rewriteTexts[T any](value T, change func(string) string) T {
	encoded, err := json.Marshal(value)
	if err != nil {
		return value
	}
	decoder := json.NewDecoder(bytes.NewReader(encoded))
	decoder.UseNumber()
	var tree any
	if decoder.Decode(&tree) != nil {
		return value
	}
	rewritten, err := json.Marshal(changeTexts(tree, change))
	if err != nil {
		return value
	}
	var result T
	if json.Unmarshal(rewritten, &result) != nil {
		return value
	}
	return result
}

func changeTexts(node any, change func(string) string) any {
	switch typed := node.(type) {
	case string:
		return change(typed)
	case []any:
		for index, item := range typed {
			typed[index] = changeTexts(item, change)
		}
	case map[string]any:
		for key, item := range typed {
			typed[key] = changeTexts(item, change)
		}
	}
	return node
}
