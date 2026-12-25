package lint

import (
	"context"
	"fmt"
	"sort"
	"strings"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
	"github.com/kunalgoesbyken/gostman/openapi"
)

type Operation struct {
	Key     string
	Method  string
	Path    string
	Pointer string
	Data    map[string]any
	Item    map[string]any
}

type Spec struct {
	Root       map[string]any
	V2         bool
	Paths      []string
	Operations []Operation
	Refs       []refUse
	Tags       map[string]bool

	ctx     context.Context
	targets map[string]refTarget
	methods []string
}

type Parameter struct {
	Name    string
	In      string
	Pointer string
}

func newSpec(ctx context.Context, root map[string]any) (*Spec, error) {
	spec := &Spec{Root: root, ctx: ctx, targets: map[string]refTarget{}, methods: openapi.MethodsOf(root)}
	if err := spec.detectVersion(); err != nil {
		return nil, err
	}
	if err := checkLimits(root); err != nil {
		return nil, err
	}
	spec.Refs = collectRefs(root)
	spec.Tags = declaredTags(root)
	spec.readOperations()
	return spec, nil
}

func (s *Spec) detectVersion() error {
	_, swagger, err := openapi.ReadVersion(s.Root)
	s.V2 = swagger
	return err
}

func (s *Spec) readOperations() {
	paths := jsonvalue.AsMap(s.Root["paths"])
	for path := range paths {
		if !strings.HasPrefix(path, "x-") {
			s.Paths = append(s.Paths, path)
		}
	}
	sort.Strings(s.Paths)
	for _, path := range s.Paths {
		item := s.resolve(paths[path])
		for _, method := range s.methods {
			if data := s.resolve(item[method]); data != nil {
				s.Operations = append(s.Operations, newOperation(path, method, data, item))
			}
		}
	}
}

func newOperation(path, method string, data, item map[string]any) Operation {
	upper := strings.ToUpper(method)
	return Operation{
		Key:     upper + " " + path,
		Method:  upper,
		Path:    path,
		Pointer: pointer("paths", path, method),
		Data:    data,
		Item:    item,
	}
}

func (s *Spec) Parameters(op Operation) []Parameter {
	itemPointer := pointer("paths", op.Path)
	found := s.parametersOf(op.Item, itemPointer)
	return append(found, s.parametersOf(op.Data, op.Pointer)...)
}

func (s *Spec) parametersOf(holder map[string]any, at string) []Parameter {
	var found []Parameter
	for index, raw := range jsonvalue.AsList(holder["parameters"]) {
		data := s.resolve(raw)
		if data == nil {
			continue
		}
		found = append(found, Parameter{
			Name:    jsonvalue.AsString(data["name"]),
			In:      jsonvalue.AsString(data["in"]),
			Pointer: fmt.Sprintf("%s/parameters/%d", at, index),
		})
	}
	return found
}

func (s *Spec) SecuritySchemes() map[string]any {
	if s.V2 {
		return jsonvalue.AsMap(s.Root["securityDefinitions"])
	}
	return jsonvalue.AsMap(jsonvalue.AsMap(s.Root["components"])["securitySchemes"])
}
