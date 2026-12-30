package openapi

import (
	"context"
	"errors"
	"fmt"
	"maps"
	"net/url"
	"path/filepath"
	"reflect"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/jsonvalue"
)

type docCtx struct {
	root map[string]any
	base string
}

type node struct {
	v any
	d *docCtx
}

type loader struct {
	ctx      context.Context
	opt      Options
	readable string
	main     *docCtx
	docs     map[string]*docCtx
	fetched  int
	warnings map[string]struct{}
	order    []string
	owners   map[uintptr]*docCtx
	merged   map[uintptr]map[string]any
	guarded  bool
	known    bool
}

func newLoader(ctx context.Context, opt Options, root map[string]any, base string) *loader {
	main := &docCtx{root: root, base: base}
	return &loader{ctx: ctx, opt: opt, readable: fileRoot(opt.Root, base), main: main, docs: map[string]*docCtx{}, warnings: map[string]struct{}{}}
}

func (l *loader) warn(message string) {
	if _, seen := l.warnings[message]; seen {
		return
	}
	l.warnings[message] = struct{}{}
	l.order = append(l.order, message)
}

func (l *loader) warningList() []string {
	if len(l.order) <= maxWarningsShown {
		return l.order
	}
	shown := append([]string{}, l.order[:maxWarningsShown]...)
	return append(shown, fmt.Sprintf("%d more warnings were left out.", len(l.order)-maxWarningsShown))
}

func (l *loader) root(v any) node { return node{v: v, d: l.main} }

func RefOf(v any) (string, bool) {
	m, ok := v.(map[string]any)
	if !ok {
		return "", false
	}
	ref, ok := m["$ref"].(string)
	return ref, ok && ref != ""
}

func (l *loader) deref(n node) (node, string) {
	return l.chase(n, nil)
}

func (l *loader) chase(n node, referring func(map[string]any)) (node, string) {
	name := ""
	for hop := 0; hop < MaxRefHops; hop++ {
		ref, ok := RefOf(n.v)
		if !ok {
			return n, name
		}
		if referring != nil {
			referring(jsonvalue.AsMap(n.v))
		}
		next, refName, err := l.follow(n.d, ref)
		if err != nil {
			l.warn(fmt.Sprintf("Could not resolve %s: %v", ref, err))
			return node{d: n.d}, name
		}
		n, name = next, refName
	}
	l.warn("A chain of $ref values is longer than the supported limit.")
	return node{d: n.d}, name
}

func (l *loader) follow(from *docCtx, ref string) (node, string, error) {
	location, pointer, _ := strings.Cut(ref, "#")
	target := from
	if location != "" {
		loaded, err := l.document(from, location)
		if err != nil {
			return node{}, "", err
		}
		target = loaded
	}
	value, err := jsonvalue.Walk(target.root, pointer)
	if err != nil {
		return node{}, "", err
	}
	name := pointerName(pointer)
	if name == "" && location != "" {
		name = strings.TrimSuffix(filepath.Base(location), filepath.Ext(location))
	}
	return node{v: value, d: target}, name, nil
}

func pointerName(pointer string) string {
	tokens := strings.Split(strings.TrimPrefix(pointer, "/"), "/")
	return jsonvalue.Unescape(tokens[len(tokens)-1])
}

func (l *loader) document(from *docCtx, location string) (*docCtx, error) {
	target, isRemote, err := l.locate(from, location)
	if err != nil {
		return nil, err
	}
	if cached, ok := l.docs[target]; ok {
		return cached, nil
	}
	if l.fetched >= l.opt.refLimit() {
		return nil, fmt.Errorf("more than %d external documents are referenced", l.opt.refLimit())
	}
	l.fetched++
	var data []byte
	if isRemote {
		data, err = l.opt.fetch(l.ctx, target, l.checkRemote)
	} else {
		data, err = l.opt.readInside(l.readable, target)
	}
	if err != nil {
		return nil, err
	}
	root, err := decode(data)
	if err != nil {
		return nil, err
	}
	loaded := &docCtx{root: root, base: target}
	l.docs[target] = loaded
	if l.owners != nil {
		l.adopt(root, loaded)
	}
	return loaded, nil
}

func (l *loader) adopt(value any, owner *docCtx) {
	switch typed := value.(type) {
	case map[string]any:
		l.owners[Identity(typed)] = owner
		for _, child := range typed {
			l.adopt(child, owner)
		}
	case []any:
		for _, child := range typed {
			l.adopt(child, owner)
		}
	}
}

func (l *loader) ownerOf(value any) *docCtx {
	if owner, found := l.owners[Identity(value)]; found {
		return owner
	}
	return l.main
}

func (l *loader) checkRemote(address *url.URL) error {
	if err := checkScheme(address); err != nil {
		return err
	}
	if !l.guardsPrivate() {
		return nil
	}
	if engine.IsInternalHost(l.ctx, address.Hostname()) {
		return fmt.Errorf("%s is a private address, and this spec was opened from a public one", address.Hostname())
	}
	return nil
}

func (l *loader) guardsPrivate() bool {
	if !l.known {
		l.guarded, l.known = l.opt.PublicOnly || l.openedFromPublicAddress(), true
	}
	return l.guarded
}

func (l *loader) openedFromPublicAddress() bool {
	origin, err := url.Parse(l.main.base)
	if err != nil || origin.Scheme != "http" && origin.Scheme != "https" {
		return false
	}
	return !engine.IsInternalOrigin(l.ctx, origin.Hostname())
}

func (l *loader) locate(from *docCtx, location string) (string, bool, error) {
	if parsed, err := url.Parse(location); err == nil && parsed.Scheme != "" && len(parsed.Scheme) > 1 {
		if err := checkScheme(parsed); err != nil {
			return "", false, err
		}
		return parsed.String(), true, nil
	}
	if from.base == "" {
		return "", false, errors.New("a relative reference needs a spec that was loaded from an address or a file")
	}
	if baseURL, err := url.Parse(from.base); err == nil && baseURL.Scheme != "" && len(baseURL.Scheme) > 1 {
		resolved, err := baseURL.Parse(location)
		if err != nil {
			return "", false, err
		}
		if err := checkScheme(resolved); err != nil {
			return "", false, err
		}
		return resolved.String(), true, nil
	}
	if !l.opt.AllowFiles {
		return "", false, errors.New("local files cannot be read here")
	}
	return filepath.Join(filepath.Dir(from.base), filepath.FromSlash(location)), false, nil
}

func Identity(v any) uintptr {
	value := reflect.ValueOf(v)
	if value.Kind() == reflect.Map || value.Kind() == reflect.Slice {
		return value.Pointer()
	}
	return 0
}

func (l *loader) child(n node, key string) node {
	m := jsonvalue.AsMap(n.v)
	if m == nil {
		return node{d: n.d}
	}
	return node{v: m[key], d: n.d}
}

type target struct {
	m    map[string]any
	d    *docCtx
	name string
	id   uintptr
}

func (l *loader) resolvedSchema(n node) target {
	return l.mergedSchema(n, withSiblings)
}

func (l *loader) conjoinedSchema(n node) target {
	return l.mergedSchema(n, allOfSiblings)
}

func (l *loader) mergedSchema(n node, merge func(schema, wrapper map[string]any) map[string]any) target {
	var wrappers []map[string]any
	var collect func(map[string]any)
	if keepsRefSiblings(versionText(l.main.root["openapi"])) {
		collect = func(wrapper map[string]any) { wrappers = append(wrappers, wrapper) }
	}
	resolved, name := l.chase(n, collect)
	found := target{m: jsonvalue.AsMap(resolved.v), d: resolved.d, name: name}
	found.id = Identity(found.m)
	for index := len(wrappers) - 1; index >= 0; index-- {
		found.m = merge(found.m, wrappers[index])
	}
	return found
}

func withSiblings(schema, wrapper map[string]any) map[string]any {
	if schema == nil || len(wrapper) <= 1 {
		return schema
	}
	merged := make(map[string]any, len(schema)+len(wrapper))
	maps.Copy(merged, schema)
	for key, value := range wrapper {
		if key != "$ref" {
			merged[key] = value
		}
	}
	return merged
}

func allOfSiblings(schema, wrapper map[string]any) map[string]any {
	if schema == nil || len(wrapper) <= 1 {
		return schema
	}
	siblings := maps.Clone(wrapper)
	delete(siblings, "$ref")
	return map[string]any{"allOf": []any{schema, siblings}}
}

func (l *loader) resolved(n node) (map[string]any, *docCtx, string) {
	r, name := l.deref(n)
	return jsonvalue.AsMap(r.v), r.d, name
}
