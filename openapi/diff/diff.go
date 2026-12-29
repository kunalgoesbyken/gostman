package diff

import (
	"context"
	"errors"
	"fmt"
	"github.com/kunalgoesbyken/gostman/jsonvalue"
	"github.com/kunalgoesbyken/gostman/locales"
	"slices"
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
	Warnings      []string `json:"warnings,omitempty"`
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
	oldSpec, err := openapi.OpenResolver(ctx, oldSource, opt)
	if err != nil {
		return Report{}, fmt.Errorf("old spec: %w", err)
	}
	newSpec, err := openapi.OpenResolver(ctx, newSource, opt)
	if err != nil {
		return Report{}, fmt.Errorf("new spec: %w", err)
	}
	if _, _, err := openapi.ReadVersion(oldSpec.Root()); err != nil {
		return Report{}, fmt.Errorf("old spec: %w", err)
	}
	if _, _, err := openapi.ReadVersion(newSpec.Root()); err != nil {
		return Report{}, fmt.Errorf("new spec: %w", err)
	}
	report := Compare(ctx, oldSpec, newSpec)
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

type comparison struct {
	resolver
	report Report
	method string
	path   string
}

func unresolved(value any) bool {
	_, isReference := jsonvalue.AsMap(value)["$ref"]
	return isReference
}

func (b *budget) blind(values ...any) bool {
	for _, value := range values {
		if unresolved(value) {
			b.cut = true
			return true
		}
	}
	return false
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

func Compare(ctx context.Context, oldSpec, newSpec *openapi.Resolver) Report {
	c := &comparison{resolver: resolver{old: oldSpec, new: newSpec, budget: newBudget(ctx), equal: map[pair]bool{}, conjunctions: map[string]map[string]any{}}, report: Report{Changes: []Change{}}}
	c.compareInfo()
	c.comparePaths()
	c.compareSecuritySchemes()
	c.sortChanges()
	c.report.Warnings = append(prefixed("old spec: ", oldSpec.Warnings()), prefixed("new spec: ", newSpec.Warnings())...)
	c.report.Truncated = c.budget.incomplete() || c.report.Breaking+c.report.NonBreaking+c.report.Informational > len(c.report.Changes)
	return c.report
}

func prefixed(prefix string, warnings []string) []string {
	out := make([]string, len(warnings))
	for index, warning := range warnings {
		out[index] = prefix + warning
	}
	return out
}

func (c *comparison) general(severity Severity, where string, said locales.Message) {
	c.method, c.path = "", ""
	c.add(severity, where, said)
}

func (c *comparison) compareInfo() {
	oldVersion := textOf(jsonvalue.AsMap(c.old.Root()["info"])["version"])
	newVersion := textOf(jsonvalue.AsMap(c.new.Root()["info"])["version"])
	if oldVersion != newVersion {
		c.general(Informational, "info.version", locales.New(locales.LintDiffVersionChanged, locales.Params{"old": oldVersion, "new": newVersion}))
	}
	if serversText(c.old.Root()) != serversText(c.new.Root()) {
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
	oldPaths, newPaths := jsonvalue.AsMap(c.old.Root()["paths"]), jsonvalue.AsMap(c.new.Root()["paths"])
	for _, path := range jsonvalue.SortedKeys(oldPaths) {
		if openapi.IsExtension(path) {
			continue
		}
		after, kept := newPaths[path]
		if !kept {
			c.removedPath(path, oldPaths[path])
			continue
		}
		oldItem, newItem := jsonvalue.AsMap(c.old.Resolve(oldPaths[path])), jsonvalue.AsMap(c.new.Resolve(after))
		if !c.budget.blind(oldItem, newItem) {
			c.comparePath(path, oldItem, newItem)
		}
	}
	for _, path := range jsonvalue.SortedKeys(newPaths) {
		if _, existed := oldPaths[path]; existed || openapi.IsExtension(path) {
			continue
		}
		for _, method := range openapi.Methods {
			if methodValue(c.new, jsonvalue.AsMap(c.new.Resolve(newPaths[path])), method) != nil {
				c.method, c.path = strings.ToUpper(method), path
				c.add(NonBreaking, "", locales.New(locales.LintDiffOperationAdded, nil))
			}
		}
	}
}

func methodValue(spec *openapi.Resolver, item map[string]any, method string) any {
	if !openapi.HasMethod(spec.Root(), method) {
		return nil
	}
	return item[method]
}

func (c *comparison) removedPath(path string, item any) {
	found := false
	for _, method := range openapi.Methods {
		if methodValue(c.old, jsonvalue.AsMap(c.old.Resolve(item)), method) != nil {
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
		before := jsonvalue.AsMap(c.old.Resolve(methodValue(c.old, oldItem, method)))
		after := jsonvalue.AsMap(c.new.Resolve(methodValue(c.new, newItem, method)))
		switch {
		case before == nil && after == nil, c.budget.blind(before, after):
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

func (c *comparison) parameters(spec *openapi.Resolver, item, operation map[string]any) map[string]map[string]any {
	found := map[string]map[string]any{}
	for _, source := range [][]any{jsonvalue.AsList(item["parameters"]), jsonvalue.AsList(operation["parameters"])} {
		for _, entry := range source {
			parameter := jsonvalue.AsMap(spec.Resolve(entry))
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

func (c *comparison) bodyOf(spec *openapi.Resolver, operation map[string]any) (map[string]any, bool, bool) {
	body := jsonvalue.AsMap(spec.Resolve(operation["requestBody"]))
	if body != nil {
		return jsonvalue.AsMap(body["content"]), body["required"] == true, true
	}
	for _, entry := range jsonvalue.AsList(operation["parameters"]) {
		parameter := jsonvalue.AsMap(spec.Resolve(entry))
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

func (c *comparison) responseContent(spec *openapi.Resolver, response any) map[string]any {
	resolved := jsonvalue.AsMap(spec.Resolve(response))
	content := jsonvalue.AsMap(resolved["content"])
	if content == nil && resolved["schema"] != nil {
		return map[string]any{"*": map[string]any{"schema": resolved["schema"]}}
	}
	return content
}

func (c *comparison) compareResponses(before, after map[string]any) {
	oldResponses, newResponses := jsonvalue.AsMap(before["responses"]), jsonvalue.AsMap(after["responses"])
	for _, code := range jsonvalue.SortedKeys(oldResponses) {
		if openapi.IsExtension(code) {
			continue
		}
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
		if _, existed := oldResponses[code]; !existed && !openapi.IsExtension(code) {
			c.add(Informational, "responses."+code, locales.New(locales.LintDiffResponseAdded, nil))
		}
	}
}

type alternative struct {
	text   string
	scopes map[string][]string
}

func (c *comparison) requirements(spec *openapi.Resolver, operation map[string]any) []alternative {
	source, defined := operation["security"]
	if !defined {
		source = spec.Root()["security"]
	}
	var alternatives []alternative
	for _, entry := range jsonvalue.AsList(source) {
		required := jsonvalue.AsMap(entry)
		found := alternative{scopes: map[string][]string{}}
		var parts []string
		for _, name := range jsonvalue.SortedKeys(required) {
			scopes := scopeNames(required[name])
			found.scopes[name] = scopes
			parts = append(parts, name+scopeText(scopes))
		}
		found.text = strings.Join(parts, "+")
		alternatives = append(alternatives, found)
	}
	sort.Slice(alternatives, func(first, second int) bool { return alternatives[first].text < alternatives[second].text })
	return alternatives
}

func scopeNames(value any) []string {
	var names []string
	for _, scope := range jsonvalue.AsList(value) {
		names = appendOnce(names, textOf(scope))
	}
	slices.Sort(names)
	return names
}

func scopeText(scopes []string) string {
	if len(scopes) == 0 {
		return ""
	}
	return "[" + strings.Join(scopes, " ") + "]"
}

func (a alternative) satisfiedBy(other alternative) bool {
	for name, scopes := range other.scopes {
		granted, required := a.scopes[name]
		if !required || len(difference(scopes, granted)) > 0 {
			return false
		}
	}
	return true
}

func covers(alternatives []alternative, wanted alternative) bool {
	return slices.ContainsFunc(alternatives, wanted.satisfiedBy)
}

func texts(alternatives []alternative) []string {
	names := make([]string, len(alternatives))
	for index, entry := range alternatives {
		names[index] = entry.text
	}
	return names
}

func (c *comparison) compareSecurity(before, after map[string]any) {
	oldAlternatives, newAlternatives := c.requirements(c.old, before), c.requirements(c.new, after)
	oldSets, newSets := texts(oldAlternatives), texts(newAlternatives)
	switch {
	case strings.Join(oldSets, "|") == strings.Join(newSets, "|"):
		return
	case len(newSets) == 0:
		c.add(NonBreaking, "security", locales.New(locales.LintDiffAuthNotRequired, nil))
	case len(oldSets) == 0:
		c.add(Breaking, "security", locales.New(locales.LintDiffAuthRequired, locales.Params{"alternatives": locales.Either(newSets)}))
	case containsAll(newSets, oldSets):
		c.add(NonBreaking, "security", locales.New(locales.LintDiffAuthAlternativeAdded, locales.Params{"alternatives": locales.Either(missing(newSets, oldSets))}))
	case !slices.ContainsFunc(oldAlternatives, func(old alternative) bool { return !covers(newAlternatives, old) }):
		c.add(NonBreaking, "security", locales.New(locales.LintDiffAuthChanged, locales.Params{"old": locales.Either(oldSets), "new": locales.Either(newSets)}))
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

func (c *comparison) schemesOf(spec *openapi.Resolver) map[string]any {
	root := spec.Root()
	if components := jsonvalue.AsMap(root["components"]); components != nil {
		return jsonvalue.AsMap(components["securitySchemes"])
	}
	return jsonvalue.AsMap(root["securityDefinitions"])
}

var schemeSettingNames = []string{"in", "name", "scheme", "openIdConnectUrl", "flow", "authorizationUrl", "tokenUrl"}

func schemeSettings(scheme map[string]any) map[string][]string {
	settings := map[string][]string{}
	describe := func(prefix string, source map[string]any) {
		for _, name := range schemeSettingNames {
			if value, present := source[name]; present {
				settings[prefix+name] = []string{textOf(value)}
			}
		}
		if scopes := jsonvalue.AsMap(source["scopes"]); scopes != nil {
			settings[prefix+"scopes"] = jsonvalue.SortedKeys(scopes)
		}
	}
	describe("", scheme)
	flows := jsonvalue.AsMap(scheme["flows"])
	if flows != nil {
		settings["flows"] = jsonvalue.SortedKeys(flows)
	}
	for _, name := range jsonvalue.SortedKeys(flows) {
		describe(name+" ", jsonvalue.AsMap(flows[name]))
	}
	return settings
}

func (c *comparison) compareSecuritySchemes() {
	oldSchemes, newSchemes := c.schemesOf(c.old), c.schemesOf(c.new)
	for _, name := range jsonvalue.SortedKeys(oldSchemes) {
		next, kept := newSchemes[name]
		before, after := jsonvalue.AsMap(c.old.Resolve(oldSchemes[name])), jsonvalue.AsMap(c.new.Resolve(next))
		switch {
		case !kept:
			c.general(Breaking, "securitySchemes."+name, locales.New(locales.LintDiffSchemeRemoved, nil))
		case textOf(before["type"]) != textOf(after["type"]):
			c.general(Breaking, "securitySchemes."+name, locales.New(locales.LintDiffSchemeTypeChanged, nil))
		default:
			c.compareSchemeSettings(name, schemeSettings(before), schemeSettings(after))
		}
	}
	for _, name := range jsonvalue.SortedKeys(newSchemes) {
		if _, existed := oldSchemes[name]; !existed {
			c.general(Informational, "securitySchemes."+name, locales.New(locales.LintDiffSchemeAdded, nil))
		}
	}
}

func (c *comparison) compareSchemeSettings(name string, before, after map[string][]string) {
	for _, setting := range jsonvalue.SortedKeys(before) {
		if flow, _, nested := strings.Cut(setting, " "); nested && !slices.Contains(after["flows"], flow) {
			continue
		}
		if len(difference(before[setting], after[setting])) > 0 {
			c.general(Breaking, "securitySchemes."+name, locales.New(locales.LintDiffSchemeChanged, locales.Params{"setting": setting, "old": strings.Join(before[setting], ", "), "new": valueOrNone(strings.Join(after[setting], ", "))}))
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
