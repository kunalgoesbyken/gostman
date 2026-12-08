package gitutil

import (
	"encoding/json"
	"path"
	"reflect"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/scan"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	KindRequest     = "request"
	KindEnvironment = "environment"
	KindFolder      = "folder"
	KindWorkspace   = "workspace"
	KindComment     = "comment"
	KindOther       = "other"

	StatusAdded    = "added"
	StatusDeleted  = "deleted"
	StatusChanged  = "changed"
	StatusConflict = "conflict"

	summaryLimit = 200
	orderKey     = "order"
	sortOrderKey = "sortOrder"
	rowNameKey   = "key"
)

var (
	ignoredKeys    = map[string]bool{"id": true, "timestamp": true, "folderId": true, "parentId": true}
	activeKeys     = []string{"preScript", "postScript"}
	headlineKeys   = []string{"name", "method", "url", "bodyType", "linkedTo"}
	objectTables   = []string{"vars", "variables", "collectionVariables", "meta", "collectionVariablesMeta"}
	unnamedOnAdded = []string{"name", orderKey}
	blankTexts     = []string{"", "{}", "[]"}
)

type FieldNote struct {
	Key     string   `json:"key"`
	Before  string   `json:"before,omitempty"`
	After   string   `json:"after,omitempty"`
	Added   []string `json:"added,omitempty"`
	Removed []string `json:"removed,omitempty"`
	Changed []string `json:"changed,omitempty"`
}

type Review struct {
	Kind   string      `json:"kind"`
	Name   string      `json:"name"`
	Status string      `json:"status"`
	Active bool        `json:"active"`
	Event  string      `json:"event,omitempty"`
	Fields []FieldNote `json:"fields"`
}

type codec struct {
	parse   func([]byte) (any, error)
	conceal func(any) any
	encode  func(any) ([]byte, error)
}

func codecOf[T any](parse func([]byte) (T, error), conceal func(T) T, encode func(T) ([]byte, error)) codec {
	return codec{
		parse:   func(content []byte) (any, error) { return parse(content) },
		conceal: func(value any) any { return conceal(value.(T)) },
		encode:  func(value any) ([]byte, error) { return encode(value.(T)) },
	}
}

var codecs = map[string]codec{
	KindRequest:     codecOf(workspace.ParseRequest, scan.ConcealRequest, workspace.EncodeRequest),
	KindFolder:      codecOf(workspace.ParseFolder, scan.ConcealFolder, workspace.EncodeFolder),
	KindEnvironment: codecOf(workspace.ParseEnvironment, scan.ConcealEnvironment, workspace.EncodeEnvironment),
}

func kindOf(file string) string {
	clean := path.Clean(strings.ReplaceAll(file, "\\", "/"))
	base := path.Base(clean)
	isYAML := strings.HasSuffix(base, ".yaml") || strings.HasSuffix(base, ".yml")
	switch {
	case strings.HasPrefix(clean, workspace.CommentsDirectory+"/"):
		return KindComment
	case !isYAML:
		return KindOther
	case clean == "gostman.yaml":
		return KindWorkspace
	case base == "folder.yaml":
		return KindFolder
	case strings.HasPrefix(clean, "environments/"):
		return KindEnvironment
	}
	return KindRequest
}

func (c codec) load(content []byte) (any, bool) {
	if content == nil {
		return nil, true
	}
	value, err := c.parse(content)
	return value, err == nil
}

func (c codec) view(value any) (string, bool) {
	if value == nil {
		return "", true
	}
	encoded, err := c.encode(c.conceal(value))
	return string(encoded), err == nil
}

type field struct {
	key   string
	value any
}

func fieldsOf(value reflect.Value, out []field) []field {
	shape := value.Type()
	for index := 0; index < shape.NumField(); index++ {
		member := shape.Field(index)
		if member.Anonymous {
			out = fieldsOf(value.Field(index), out)
			continue
		}
		name, _, _ := strings.Cut(member.Tag.Get("json"), ",")
		if name == sortOrderKey {
			name = orderKey
		}
		if name != "" && name != "-" && !ignoredKeys[name] {
			out = append(out, field{name, value.Field(index).Interface()})
		}
	}
	return out
}

func fieldList(value any, like any) []field {
	if value == nil {
		value = reflect.Zero(reflect.TypeOf(like)).Interface()
	}
	return fieldsOf(reflect.ValueOf(value), nil)
}

func normalized(value any) any {
	switch typed := value.(type) {
	case string:
		if slices.Contains(blankTexts, strings.TrimSpace(typed)) {
			return ""
		}
	case engine.Auth:
		if workspace.IsBlankAuth(typed) {
			return engine.Auth{}
		}
	}
	return value
}

func nameOf(value any) string {
	return reflect.ValueOf(value).FieldByName("Name").String()
}

func rowTable(raw string, withObjects bool) (map[string]string, bool) {
	trimmed := strings.TrimSpace(raw)
	table := map[string]string{}
	if trimmed == "" || trimmed == "{}" {
		return table, true
	}
	var list []map[string]any
	if json.Unmarshal([]byte(trimmed), &list) == nil {
		for _, entry := range list {
			name, isText := entry[rowNameKey].(string)
			if !isText {
				return nil, false
			}
			encoded, _ := json.Marshal(entry)
			table[name] = string(encoded)
		}
		return table, true
	}
	var object map[string]any
	if !withObjects || json.Unmarshal([]byte(trimmed), &object) != nil {
		return nil, false
	}
	for name, value := range object {
		encoded, _ := json.Marshal(value)
		table[name] = string(encoded)
	}
	return table, true
}

func tableNotes(note *FieldNote, before, after any) {
	oldText, oldIsText := before.(string)
	newText, newIsText := after.(string)
	if !oldIsText || !newIsText {
		return
	}
	withObjects := slices.Contains(objectTables, note.Key)
	old, oldOK := rowTable(oldText, withObjects)
	next, nextOK := rowTable(newText, withObjects)
	if !oldOK || !nextOK {
		return
	}
	for name, value := range next {
		previous, existed := old[name]
		switch {
		case !existed:
			note.Added = append(note.Added, name)
		case previous != value:
			note.Changed = append(note.Changed, name)
		}
	}
	for name := range old {
		if _, kept := next[name]; !kept {
			note.Removed = append(note.Removed, name)
		}
	}
	slices.Sort(note.Added)
	slices.Sort(note.Removed)
	slices.Sort(note.Changed)
}

func headline(note *FieldNote, shownBefore, shownAfter any) {
	if slices.Contains(headlineKeys, note.Key) {
		note.Before, _ = shownBefore.(string)
		note.After, _ = shownAfter.(string)
	}
	if auth, isAuth := shownBefore.(engine.Auth); isAuth && note.Key == "auth" {
		next, _ := shownAfter.(engine.Auth)
		if auth.Type != next.Type {
			note.Before, note.After = auth.Type, next.Type
		}
	}
}

func review(kind string, status string, before, after, shownBefore, shownAfter any) *Review {
	like := before
	if like == nil {
		like = after
	}
	old, next := fieldList(before, like), fieldList(after, like)
	oldShown, nextShown := fieldList(shownBefore, like), fieldList(shownAfter, like)
	found := &Review{Kind: kind, Status: status, Fields: []FieldNote{}}
	found.Name = nameOf(like)
	if after != nil {
		found.Name = nameOf(after)
	}
	for index := range old {
		key := old[index].key
		if reflect.DeepEqual(normalized(old[index].value), normalized(next[index].value)) {
			continue
		}
		if status != StatusChanged && slices.Contains(unnamedOnAdded, key) {
			continue
		}
		note := FieldNote{Key: key}
		tableNotes(&note, old[index].value, next[index].value)
		headline(&note, oldShown[index].value, nextShown[index].value)
		found.Fields = append(found.Fields, note)
		found.Active = found.Active || slices.Contains(activeKeys, key)
	}
	return found
}

type examined struct {
	review *Review
	before string
	after  string
}

func examine(file string, before, after []byte, withViews bool) *examined {
	kind := kindOf(file)
	if kind == KindComment {
		return examineComment(before, after, withViews)
	}
	format, known := codecs[kind]
	if !known {
		return nil
	}
	old, oldOK := format.load(before)
	next, nextOK := format.load(after)
	if !oldOK || !nextOK || (old == nil && next == nil) {
		return nil
	}
	status := StatusChanged
	switch {
	case old == nil:
		status = StatusAdded
	case next == nil:
		status = StatusDeleted
	}
	shownOld, shownNext := old, next
	if old != nil {
		shownOld = format.conceal(old)
	}
	if next != nil {
		shownNext = format.conceal(next)
	}
	found := &examined{review: review(kind, status, old, next, shownOld, shownNext)}
	if withViews {
		var beforeOK, afterOK bool
		found.before, beforeOK = format.view(old)
		found.after, afterOK = format.view(next)
		if !beforeOK || !afterOK {
			return nil
		}
	}
	return found
}

func (r Repo) headContent(file string) []byte {
	out, err := r.run("show", "HEAD:"+file)
	if err != nil {
		return nil
	}
	return []byte(out)
}

func (r Repo) Summaries(changes []Change) {
	for index := range changes {
		if index >= summaryLimit {
			return
		}
		change := &changes[index]
		if change.Kind == KindOther {
			continue
		}
		if change.Conflict {
			change.Review = &Review{Kind: change.Kind, Status: StatusConflict, Fields: []FieldNote{}}
			continue
		}
		var before []byte
		if !change.Untracked && change.Index != "A" {
			before = r.headContent(firstNonEmpty(change.OrigPath, change.Path))
		}
		var after []byte
		if change.Worktree != "D" && change.Index != "D" {
			after = r.readWorktree(change.Path)
		}
		if len(before) > reviewLimit || len(after) > reviewLimit {
			continue
		}
		if found := examine(r.inScope(change.Path), before, after, false); found != nil {
			change.Review = found.review
		}
	}
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if value != "" {
			return value
		}
	}
	return ""
}
