package diff

import (
	"context"
	"errors"
	"fmt"
	"github.com/kunalgoesbyken/gostman/jsonvalue"
	"github.com/kunalgoesbyken/gostman/locales"
	"sort"
	"strings"

	"github.com/kunalgoesbyken/gostman/openapi"
)

type Severity string

const (
	Breaking      Severity = "breaking"
	NonBreaking   Severity = "non-breaking"
	Informational Severity = "informational"

	FailBreaking = "breaking"
	FailAny      = "any"
	FailNone     = "none"

	maxChanges = 5000
)

type Change struct {
	Severity Severity `json:"severity"`
	Method   string   `json:"method,omitempty"`
	Path     string   `json:"path,omitempty"`
	Where    string   `json:"where,omitempty"`
	Message  string   `json:"message"`

	Localized *locales.Message `json:"localized,omitempty"`
}

type Report struct {
	Changes       []Change `json:"changes"`
	Breaking      int      `json:"breaking"`
	NonBreaking   int      `json:"nonBreaking"`
	Informational int      `json:"informational"`
	Truncated     bool     `json:"truncated"`
}

type Query struct {
	Old openapi.Source `json:"old"`
	New openapi.Source `json:"new"`
}

type Reply struct {
	Error  string  `json:"error,omitempty"`
	Report *Report `json:"report,omitempty"`
	Text   string  `json:"text,omitempty"`
}

func (r Report) Reaches(failOn string) bool {
	if r.Truncated && failOn != FailNone {
		return true
	}
	switch failOn {
	case FailBreaking:
		return r.Breaking > 0
	case FailAny:
		return len(r.Changes) > 0
	}
	return false
}

func Run(ctx context.Context, oldSource, newSource openapi.Source, opt openapi.Options) (Report, error) {
	oldRoot, err := openapi.ReadRoot(ctx, oldSource, opt)
	if err != nil {
		return Report{}, fmt.Errorf("old spec: %w", err)
	}
	newRoot, err := openapi.ReadRoot(ctx, newSource, opt)
	if err != nil {
		return Report{}, fmt.Errorf("new spec: %w", err)
	}
	if err := checkSpec(oldRoot); err != nil {
		return Report{}, fmt.Errorf("old spec: %w", err)
	}
	if err := checkSpec(newRoot); err != nil {
		return Report{}, fmt.Errorf("new spec: %w", err)
	}
	report := Compare(ctx, oldRoot, newRoot)
	if ctx.Err() != nil {
		return Report{}, errors.New("the comparison took too long and was stopped")
	}
	return report, nil
}

func Handle(ctx context.Context, query Query, opt openapi.Options) Reply {
	if query.Old == (openapi.Source{}) {
		text, err := openapi.ReadText(ctx, query.New, opt)
		if err != nil {
			return Reply{Error: err.Error()}
		}
		return Reply{Text: text}
	}
	report, err := Run(ctx, query.Old, query.New, opt)
	if err != nil {
		return Reply{Error: err.Error()}
	}
	return Reply{Report: &report}
}

func checkSpec(root map[string]any) error {
	if root["openapi"] == nil && root["swagger"] == nil {
		return errors.New("the document is not an OpenAPI or Swagger spec")
	}
	return nil
}

type comparison struct {
	resolver
	report Report
	method string
	path   string
}

func (c *comparison) add(severity Severity, where string, said locales.Message) {
	if len(c.report.Changes) < maxChanges {
		c.report.Changes = append(c.report.Changes, Change{Severity: severity, Method: c.method, Path: c.path, Where: where, Message: said.String(), Localized: &said})
	}
	switch severity {
	case Breaking:
		c.report.Breaking++
	case NonBreaking:
		c.report.NonBreaking++
	default:
		c.report.Informational++
	}
}

func Compare(ctx context.Context, oldRoot, newRoot map[string]any) Report {
	c := &comparison{resolver: resolver{old: oldRoot, new: newRoot, budget: newBudget(ctx)}, report: Report{Changes: []Change{}}}
	c.compareInfo()
	c.comparePaths()
	c.compareSecuritySchemes()
	c.sortChanges()
	c.report.Truncated = c.budget.incomplete() || c.report.Breaking+c.report.NonBreaking+c.report.Informational > len(c.report.Changes)
	return c.report
}

func (c *comparison) general(severity Severity, where string, said locales.Message) {
	c.method, c.path = "", ""
	c.add(severity, where, said)
}

func (c *comparison) compareInfo() {
	oldVersion := textOf(jsonvalue.AsMap(c.old["info"])["version"])
	newVersion := textOf(jsonvalue.AsMap(c.new["info"])["version"])
	if oldVersion != newVersion {
		c.general(Informational, "info.version", locales.New(locales.LintDiffVersionChanged, locales.Params{"old": oldVersion, "new": newVersion}))
	}
	if serversText(c.old) != serversText(c.new) {
		c.general(Informational, "servers", locales.New(locales.LintDiffServersChanged, nil))
	}
}

func serversText(root map[string]any) string {
	var urls []string
	for _, server := range jsonvalue.AsList(root["servers"]) {
		urls = append(urls, textOf(jsonvalue.AsMap(server)["url"]))
	}
	if host := textOf(root["host"]); host != "" {
		urls = append(urls, host+textOf(root["basePath"]))
	}
	sort.Strings(urls)
	return strings.Join(urls, ",")
}

func (c *comparison) comparePaths() {
	oldPaths, newPaths := jsonvalue.AsMap(c.old["paths"]), jsonvalue.AsMap(c.new["paths"])
	for _, path := range jsonvalue.SortedKeys(oldPaths) {
		after, kept := newPaths[path]
		if !kept {
			c.removedPath(path, oldPaths[path])
			continue
		}
		c.comparePath(path, jsonvalue.AsMap(resolve(c.old, oldPaths[path])), jsonvalue.AsMap(resolve(c.new, after)))
	}
	for _, path := range jsonvalue.SortedKeys(newPaths) {
		if _, existed := oldPaths[path]; existed {
			continue
		}
		for _, method := range openapi.Methods {
			if methodValue(c.new, jsonvalue.AsMap(resolve(c.new, newPaths[path])), method) != nil {
				c.method, c.path = strings.ToUpper(method), path
				c.add(NonBreaking, "", locales.New(locales.LintDiffOperationAdded, nil))
			}
		}
	}
}

func methodValue(root, item map[string]any, method string) any {
	if !openapi.HasMethod(root, method) {
		return nil
	}
	return item[method]
}

func (c *comparison) removedPath(path string, item any) {
	found := false
	for _, method := range openapi.Methods {
		if methodValue(c.old, jsonvalue.AsMap(resolve(c.old, item)), method) != nil {
			found = true
			c.method, c.path = strings.ToUpper(method), path
			c.add(Breaking, "", locales.New(locales.LintDiffOperationRemoved, nil))
		}
	}
	if !found {
		c.method, c.path = "", path
		c.add(Breaking, "", locales.New(locales.LintDiffPathRemoved, nil))
	}
}

func (c *comparison) comparePath(path string, oldItem, newItem map[string]any) {
	for _, method := range openapi.Methods {
		c.method, c.path = strings.ToUpper(method), path
		before := jsonvalue.AsMap(resolve(c.old, methodValue(c.old, oldItem, method)))
		after := jsonvalue.AsMap(resolve(c.new, methodValue(c.new, newItem, method)))
		switch {
		case before == nil && after == nil:
			continue
		case after == nil:
			c.add(Breaking, "", locales.New(locales.LintDiffOperationRemoved, nil))
		case before == nil:
			c.add(NonBreaking, "", locales.New(locales.LintDiffOperationAdded, nil))
		default:
			c.compareOperation(oldItem, newItem, before, after)
		}
	}
}

func (c *comparison) compareOperation(oldItem, newItem, before, after map[string]any) {
	if after["deprecated"] == true && before["deprecated"] != true {
		c.add(Informational, "", locales.New(locales.LintDiffOperationDeprecated, nil))
	}
	oldParams := c.parameters(c.old, oldItem, before)
	newParams := c.parameters(c.new, newItem, after)
	c.compareParameters(oldParams, newParams)
	c.compareBody(before, after)
	c.compareResponses(before, after)
	c.compareSecurity(before, after)
}

func (c *comparison) parameters(root map[string]any, item, operation map[string]any) map[string]map[string]any {
	found := map[string]map[string]any{}
	for _, source := range [][]any{jsonvalue.AsList(item["parameters"]), jsonvalue.AsList(operation["parameters"])} {
		for _, entry := range source {
			parameter := jsonvalue.AsMap(resolve(root, entry))
			if parameter != nil {
				found[textOf(parameter["in"])+" "+textOf(parameter["name"])] = parameter
			}
		}
	}
	return found
}

func (c *comparison) compareParameters(before, after map[string]map[string]any) {
	for _, key := range sortedParameterKeys(before) {
		now, kept := after[key]
		if !kept {
			c.add(NonBreaking, parameterPlace(key), locales.New(locales.LintDiffParameterRemoved, nil))
			continue
		}
		was := before[key]
		switch {
		case now["required"] == true && was["required"] != true:
			c.add(Breaking, parameterPlace(key), locales.New(locales.LintDiffParameterNowRequired, nil))
		case now["required"] != true && was["required"] == true:
			c.add(NonBreaking, parameterPlace(key), locales.New(locales.LintDiffParameterNoLongerRequired, nil))
		}
		c.schemas(parameterSchema(was), parameterSchema(now), asRequest, parameterPlace(key), c.add)
	}
	for _, key := range sortedParameterKeys(after) {
		if _, existed := before[key]; existed {
			continue
		}
		if after[key]["required"] == true {
			c.add(Breaking, parameterPlace(key), locales.New(locales.LintDiffRequiredParameterAdded, nil))
		} else {
			c.add(NonBreaking, parameterPlace(key), locales.New(locales.LintDiffOptionalParameterAdded, nil))
		}
	}
}

func parameterSchema(parameter map[string]any) any {
	if parameter["schema"] != nil {
		return parameter["schema"]
	}
	return map[string]any{"type": parameter["type"], "enum": parameter["enum"], "format": parameter["format"]}
}

func sortedParameterKeys(values map[string]map[string]any) []string {
	keys := make([]string, 0, len(values))
	for key := range values {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	return keys
}

func (c *comparison) bodyOf(root map[string]any, operation map[string]any) (map[string]any, bool, bool) {
	body := jsonvalue.AsMap(resolve(root, operation["requestBody"]))
	if body != nil {
		return jsonvalue.AsMap(body["content"]), body["required"] == true, true
	}
	for _, entry := range jsonvalue.AsList(operation["parameters"]) {
		parameter := jsonvalue.AsMap(resolve(root, entry))
		if textOf(parameter["in"]) == "body" {
			return map[string]any{"*": map[string]any{"schema": parameter["schema"]}}, parameter["required"] == true, true
		}
	}
	return nil, false, false
}

func (c *comparison) compareBody(before, after map[string]any) {
	oldContent, oldRequired, hadOld := c.bodyOf(c.old, before)
	newContent, newRequired, hasNew := c.bodyOf(c.new, after)
	switch {
	case !hadOld && !hasNew:
		return
	case !hadOld && newRequired:
		c.add(Breaking, bodyPlace, locales.New(locales.LintDiffRequiredBodyAdded, nil))
		return
	case !hadOld:
		c.add(NonBreaking, bodyPlace, locales.New(locales.LintDiffOptionalBodyAdded, nil))
		return
	case !hasNew:
		c.add(NonBreaking, bodyPlace, locales.New(locales.LintDiffBodyRemoved, nil))
		return
	case newRequired && !oldRequired:
		c.add(Breaking, bodyPlace, locales.New(locales.LintDiffBodyNowRequired, nil))
	}
	for _, media := range jsonvalue.SortedKeys(oldContent) {
		next, kept := newContent[media]
		if !kept {
			c.add(Breaking, bodyPlace+"."+media, locales.New(locales.LintDiffContentTypeNotAccepted, nil))
			continue
		}
		c.schemas(jsonvalue.AsMap(oldContent[media])["schema"], jsonvalue.AsMap(next)["schema"], asRequest, bodyPlace, c.add)
	}
	for _, media := range jsonvalue.SortedKeys(newContent) {
		if _, existed := oldContent[media]; !existed {
			c.add(NonBreaking, bodyPlace+"."+media, locales.New(locales.LintDiffContentTypeAdded, nil))
		}
	}
}

func (c *comparison) responseContent(root map[string]any, response any) map[string]any {
	resolved := jsonvalue.AsMap(resolve(root, response))
	content := jsonvalue.AsMap(resolved["content"])
	if content == nil && resolved["schema"] != nil {
		return map[string]any{"*": map[string]any{"schema": resolved["schema"]}}
	}
	return content
}

func (c *comparison) compareResponses(before, after map[string]any) {
	oldResponses, newResponses := jsonvalue.AsMap(before["responses"]), jsonvalue.AsMap(after["responses"])
	for _, code := range jsonvalue.SortedKeys(oldResponses) {
		next, kept := newResponses[code]
		where := "responses." + code
		if !kept {
			severity := NonBreaking
			if strings.HasPrefix(code, "2") {
				severity = Breaking
			}
			c.add(severity, where, locales.New(locales.LintDiffResponseRemoved, nil))
			continue
		}
		oldContent, newContent := c.responseContent(c.old, oldResponses[code]), c.responseContent(c.new, next)
		for _, media := range jsonvalue.SortedKeys(oldContent) {
			nextMedia, present := newContent[media]
			if !present {
				c.add(Breaking, where+"."+media, locales.New(locales.LintDiffContentTypeNotReturned, nil))
				continue
			}
			c.schemas(jsonvalue.AsMap(oldContent[media])["schema"], jsonvalue.AsMap(nextMedia)["schema"], asResponse, where, c.add)
		}
	}
	for _, code := range jsonvalue.SortedKeys(newResponses) {
		if _, existed := oldResponses[code]; !existed {
			c.add(Informational, "responses."+code, locales.New(locales.LintDiffResponseAdded, nil))
		}
	}
}

func (c *comparison) requirements(root, operation map[string]any) []string {
	source, defined := operation["security"]
	if !defined {
		source = root["security"]
	}
	var sets []string
	for _, entry := range jsonvalue.AsList(source) {
		names := jsonvalue.SortedKeys(jsonvalue.AsMap(entry))
		sets = append(sets, strings.Join(names, "+"))
	}
	sort.Strings(sets)
	return sets
}

func (c *comparison) compareSecurity(before, after map[string]any) {
	oldSets, newSets := c.requirements(c.old, before), c.requirements(c.new, after)
	switch {
	case strings.Join(oldSets, "|") == strings.Join(newSets, "|"):
		return
	case len(newSets) == 0:
		c.add(NonBreaking, "security", locales.New(locales.LintDiffAuthNotRequired, nil))
	case len(oldSets) == 0:
		c.add(Breaking, "security", locales.New(locales.LintDiffAuthRequired, locales.Params{"alternatives": locales.Either(newSets)}))
	case containsAll(newSets, oldSets):
		c.add(NonBreaking, "security", locales.New(locales.LintDiffAuthAlternativeAdded, locales.Params{"alternatives": locales.Either(missing(newSets, oldSets))}))
	default:
		c.add(Breaking, "security", locales.New(locales.LintDiffAuthChanged, locales.Params{"old": locales.Either(oldSets), "new": locales.Either(newSets)}))
	}
}

func containsAll(set, subset []string) bool {
	return len(missing(subset, set)) == 0
}

func missing(set, known []string) []string {
	var absent []string
	for _, item := range set {
		found := false
		for _, other := range known {
			found = found || other == item
		}
		if !found {
			absent = append(absent, item)
		}
	}
	return absent
}

func (c *comparison) schemesOf(root map[string]any) map[string]any {
	if components := jsonvalue.AsMap(root["components"]); components != nil {
		return jsonvalue.AsMap(components["securitySchemes"])
	}
	return jsonvalue.AsMap(root["securityDefinitions"])
}

func (c *comparison) compareSecuritySchemes() {
	oldSchemes, newSchemes := c.schemesOf(c.old), c.schemesOf(c.new)
	for _, name := range jsonvalue.SortedKeys(oldSchemes) {
		next, kept := newSchemes[name]
		switch {
		case !kept:
			c.general(Breaking, "securitySchemes."+name, locales.New(locales.LintDiffSchemeRemoved, nil))
		case textOf(jsonvalue.AsMap(oldSchemes[name])["type"]) != textOf(jsonvalue.AsMap(next)["type"]):
			c.general(Breaking, "securitySchemes."+name, locales.New(locales.LintDiffSchemeTypeChanged, nil))
		}
	}
	for _, name := range jsonvalue.SortedKeys(newSchemes) {
		if _, existed := oldSchemes[name]; !existed {
			c.general(Informational, "securitySchemes."+name, locales.New(locales.LintDiffSchemeAdded, nil))
		}
	}
}

var severityOrder = map[Severity]int{Breaking: 0, NonBreaking: 1, Informational: 2}

func (c *comparison) sortChanges() {
	sort.SliceStable(c.report.Changes, func(first, second int) bool {
		a, b := c.report.Changes[first], c.report.Changes[second]
		if severityOrder[a.Severity] != severityOrder[b.Severity] {
			return severityOrder[a.Severity] < severityOrder[b.Severity]
		}
		if a.Path != b.Path {
			return a.Path < b.Path
		}
		return a.Method < b.Method
	})
}

const bodyPlace = "requestBody"

func parameterPlace(key string) string {
	return "parameters." + strings.ReplaceAll(key, " ", ".")
}
