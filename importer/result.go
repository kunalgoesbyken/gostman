package importer

import (
	"encoding/json"
	"net/url"
	"slices"
	"strings"
	"time"
	"unicode"

	guid "github.com/kunalgoesbyken/gostman/engine/dynamic"
	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/redact"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	untitledRequest     = "Untitled request"
	untitledFolder      = "Folder"
	untitledEnvironment = "Environment"
	defaultMethod       = "GET"
	shownNames          = 5
	tokenCharacters     = "!#$%&'*+-.^_`|~"
)

type Source struct {
	Name         string `json:"name"`
	Format       string `json:"format"`
	Collections  int    `json:"collections"`
	Requests     int    `json:"requests"`
	Folders      int    `json:"folders"`
	Environments int    `json:"environments"`
	Globals      int    `json:"globals"`
}

type Result struct {
	Sources       []Source                `json:"sources"`
	Requests      []workspace.Request     `json:"requests"`
	Folders       []workspace.Folder      `json:"folders"`
	Environments  []workspace.Environment `json:"environments"`
	Globals       []workspace.Environment `json:"globals,omitempty"`
	Variables     map[string]string       `json:"variables"`
	VariablesMeta string                  `json:"variablesMeta,omitempty"`
	Settings      *workspace.Settings     `json:"settings,omitempty"`
	Warnings      []string                `json:"warnings"`
	Notes         []string                `json:"notes,omitempty"`
	Remarks       []Remark                `json:"remarks,omitempty"`
	Skipped       []string                `json:"skipped"`
	SkippedSaid   []locales.Message       `json:"skippedLocalized,omitempty"`
	SharedOrder   bool                    `json:"sharedOrder"`
	Flows         []workspace.Flow        `json:"flows,omitempty"`
}

const (
	RemarkScripts = "scripts"
	RemarkOAuth   = "oauth"
	RemarkFiles   = "files"
	RemarkFlows   = "flows"
	RemarkProxy   = "proxy"
)

type Remark struct {
	Kind    string `json:"kind,omitempty"`
	Text    string `json:"text"`
	Warning bool   `json:"warning,omitempty"`

	Localized *locales.Message `json:"localized,omitempty"`
}

type collector struct {
	Result
	leading []Remark
	remarks []Remark
	flagSet
	full    bool
	limit   int
	inPlace bool
	scripts scriptTally

	scriptHosts []scriptHost
	scriptTime  time.Duration
	budgetSaid  bool

	translations map[translationKey]scriptTranslation

	visitedNodes map[*insomniaNode]bool
	scoped       map[string]scopedFolder
	protos       map[string]string
	protoBytes   int
	protoCarried int
	protoSets    map[*protoFile]attachedProtos
	protoBuilt   map[protoKey][]protoFile
	places       map[string]int64

	postmanRoots        []string
	postmanEnvironments map[string]bool
}

var importOnlyNotes = map[locales.Code]bool{locales.ImporterScripts: true, locales.ImporterBrunoSecrets: true}

var flagKinds = map[locales.Code]string{
	locales.ImporterScripts:         RemarkScripts,
	locales.ImporterForeignCalls:    RemarkScripts,
	locales.ImporterHttpHandlerFile: RemarkScripts,
	locales.ImporterOauth:           RemarkOAuth,
	locales.ImporterOauthParams:     RemarkOAuth,
	locales.ImporterOauthPasted:     RemarkOAuth,
	locales.ImporterProxy:           RemarkProxy,
}

func newCollector(limit int) *collector {
	return &collector{limit: limit, Result: Result{Variables: map[string]string{}}, visitedNodes: map[*insomniaNode]bool{}, scoped: map[string]scopedFolder{}, places: map[string]int64{}}
}

var newID = guid.NewGUID

func clip(text string, limit int) string {
	if runes := []rune(text); len(runes) > limit {
		return string(runes[:limit])
	}
	return text
}

func cleanName(name, fallback string) string {
	cleaned := strings.TrimFunc(name, unicode.IsSpace)
	if cleaned == "" {
		return fallback
	}
	return clip(cleaned, limits.MaxNameChars)
}

const (
	schemeMark   = "://"
	userinfoMark = "@"
	pathMark     = "/"
	queryMark    = "?"
	fragmentMark = "#"
	pairJoin     = "&"
	pairAssign   = "="
)

func authorityStarts(address string) []int {
	scheme := strings.Index(address, schemeMark)
	if scheme < 0 {
		return []int{0}
	}
	start := scheme + len(schemeMark)
	if strings.ContainsAny(address[:scheme], pathMark+queryMark+fragmentMark) {
		return []int{0, start}
	}
	return []int{start}
}

func splitUserinfo(address string) (head, userinfo, tail string, found bool) {
	for _, start := range authorityStarts(address) {
		end := len(address)
		if cut := strings.IndexAny(address[start:], pathMark+queryMark+fragmentMark); cut >= 0 {
			end = start + cut
		}
		if at := strings.LastIndex(address[start:end], userinfoMark); at >= 0 {
			return address[:start], address[start : start+at], address[start+at+len(userinfoMark):], true
		}
	}
	return "", "", "", false
}

func withoutUserinfo(address string) string {
	head, _, tail, found := splitUserinfo(address)
	if !found {
		return address
	}
	return head + tail
}

func visibleQuery(query string) string {
	pairs := strings.Split(query, pairJoin)
	for index, pair := range pairs {
		key, _, assigned := strings.Cut(pair, pairAssign)
		name, err := url.QueryUnescape(key)
		if err != nil {
			name = key
		}
		if assigned && redact.IsSensitiveName(name) {
			pairs[index] = key
		}
	}
	return strings.Join(pairs, pairJoin)
}

func addressWithoutSecrets(raw string) string {
	withoutFragment, _, _ := strings.Cut(raw, fragmentMark)
	base, query, hasQuery := strings.Cut(withoutFragment, queryMark)
	base = withoutUserinfo(base)
	if !hasQuery {
		return base
	}
	return base + queryMark + visibleQuery(query)
}

func defaultRequestName(method, address string) string {
	return strings.TrimSpace(method + " " + addressWithoutSecrets(address))
}

func validMethod(method string) bool {
	if method == "" || method != strings.ToUpper(method) || method[0] < 'A' || method[0] > 'Z' {
		return false
	}
	for _, r := range method {
		if !strings.ContainsRune(tokenCharacters, r) && (r < 'A' || r > 'Z') && (r < '0' || r > '9') {
			return false
		}
	}
	return true
}

func (c *collector) flagMethod(name, authored, kept string) {
	if upper := strings.ToUpper(strings.TrimSpace(authored)); upper != "" && upper != kept {
		c.flag(locales.ImporterMethodReplaced, name)
	}
}

func isMethod(token string) bool {
	return len(token) <= limits.MaxMethodLength && validMethod(token)
}

func cleanMethod(method string) string {
	upper := strings.ToUpper(strings.TrimSpace(method))
	if !isMethod(upper) {
		return defaultMethod
	}
	return upper
}

func objectJSON(values map[string]string) string {
	encoded, err := json.Marshal(values)
	if err != nil {
		return "{}"
	}
	return string(encoded)
}

func newRequest(name, method, url string) workspace.Request {
	request := workspace.BlankRequest(newID())
	request.Name = cleanName(name, untitledRequest)
	request.Method = cleanMethod(method)
	request.URL = url
	return request
}

func (c *collector) nextPlace(parentID string) int64 {
	c.places[parentID] += workspace.OrderStep
	return c.places[parentID]
}

func (c *collector) addFolder(name, parentID string) string {
	folder := workspace.Folder{Id: newID(), Name: cleanName(name, untitledFolder), ParentId: parentID, SortOrder: c.nextPlace(parentID)}
	c.keepFolder(folder)
	return folder.Id
}

func (c *collector) keepFolder(folder workspace.Folder) {
	if c.room() {
		c.Folders = append(c.Folders, folder)
	}
}

func (c *collector) room() bool {
	if len(c.Folders)+len(c.Requests) < c.limit {
		return true
	}
	c.full = true
	return false
}

func (c *collector) addRequest(request workspace.Request) {
	request.SortOrder = c.nextPlace(request.FolderId)
	c.keepRequest(request)
}

func (c *collector) keepRequest(request workspace.Request) {
	if c.room() {
		c.Requests = append(c.Requests, request)
	}
}

func (c *collector) skip(code locales.Code, params locales.Params) {
	said := locales.New(code, params)
	c.Skipped = append(c.Skipped, said.String())
	c.SkippedSaid = append(c.SkippedSaid, said)
}

func (c *collector) warnDepth() {
	c.leadOnce(locales.New(locales.ImporterDepth, locales.Params{"count": limits.MaxFolderDepth}))
}

func (c *collector) read(name, format string, run func()) {
	requests, folders, environments, globals := len(c.Requests), len(c.Folders), len(c.Environments), len(c.Globals)
	run()
	collections := countCollections(c.Folders[folders:])
	c.Sources = append(c.Sources, Source{
		Name:         name,
		Format:       format,
		Collections:  collections,
		Requests:     len(c.Requests) - requests,
		Folders:      len(c.Folders) - folders - collections,
		Environments: len(c.Environments) - environments,
		Globals:      len(c.Globals) - globals,
	})
}

func appendUnique(items []string, item string) []string {
	if slices.Contains(items, item) {
		return items
	}
	return append(items, item)
}

func remarkOf(kind string, said locales.Message, warning bool) Remark {
	return Remark{Kind: kind, Text: said.String(), Warning: warning, Localized: &said}
}

func (c *collector) warn(kind string, said locales.Message) {
	c.remarks = append(c.remarks, remarkOf(kind, said, true))
}

func (c *collector) remarked(said locales.Message) bool {
	return slices.ContainsFunc(c.remarks, func(remark Remark) bool { return remark.Text == said.String() })
}

func (c *collector) warnOnce(kind string, said locales.Message) {
	if !c.remarked(said) {
		c.warn(kind, said)
	}
}

func (c *collector) noteOnce(kind string, said locales.Message) {
	if !c.remarked(said) {
		c.note(kind, said)
	}
}

func (c *collector) note(kind string, said locales.Message) {
	c.remarks = append(c.remarks, remarkOf(kind, said, false))
}

func (c *collector) lead(said locales.Message) {
	c.leading = append(c.leading, remarkOf("", said, true))
}

func (c *collector) leadOnce(said locales.Message) {
	if !slices.ContainsFunc(c.leading, func(remark Remark) bool { return remark.Text == said.String() }) {
		c.lead(said)
	}
}

func (c *collector) leadText(texts []string) {
	c.leading = append(c.leading, plainRemarks(texts, true)...)
}

func (c *collector) result() Result {
	result := c.Result
	result.SharedOrder = true
	remarks := append(slices.Clone(c.leading), c.remarks...)
	for _, code := range c.codes {
		if c.inPlace && importOnlyNotes[code] {
			continue
		}
		remarks = append(remarks, remarkOf(flagKinds[code], flagged(code, c.byCode[code]), true))
	}
	if c.full {
		remarks = append(remarks, remarkOf("", locales.New(locales.ImporterTooManyItems, locales.Params{"count": c.limit}), true))
	}
	result.Remarks = append(remarks, plainRemarks(c.Notes, false)...)
	result.Warnings, result.Notes = remarkTexts(result.Remarks, true), remarkTexts(result.Remarks, false)
	return result
}

func plainRemarks(texts []string, warning bool) []Remark {
	remarks := make([]Remark, len(texts))
	for index, text := range texts {
		remarks[index] = Remark{Text: text, Warning: warning}
	}
	return remarks
}

func remarkTexts(remarks []Remark, warning bool) []string {
	texts := []string{}
	for _, remark := range remarks {
		if remark.Warning == warning {
			texts = append(texts, remark.Text)
		}
	}
	return texts
}

func flagged(code locales.Code, names []string) locales.Message {
	params := locales.Params{"names": listNames(names), "count": len(names)}
	if code == locales.ImporterHttpProcessEnv {
		params["example"] = processExample
	}
	return locales.New(code, params)
}

func listNames(names []string) any {
	shown := names
	if len(shown) > shownNames {
		shown = shown[:shownNames]
	}
	listed := locales.Unit(quotedNames(shown))
	if hidden := len(names) - len(shown); hidden > 0 {
		return locales.New(locales.ImporterAndMore, locales.Params{"names": listed, "count": hidden})
	}
	return listed
}

func quotedNames(names []string) []string {
	quoted := make([]string, len(names))
	for index, name := range names {
		quoted[index] = `"` + name + `"`
	}
	return quoted
}
