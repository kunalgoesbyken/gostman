package main

import (
	"bufio"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"os"
	"path/filepath"
	"slices"
	"strings"
)

const (
	boundStruct    = "App"
	exportPrefix   = "export function "
	generatedJS    = "App.js"
	generatedTypes = "App.d.ts"
	exitUsage      = 2
)

type method struct {
	name   string
	params int
}

func main() {
	if len(os.Args) != 3 {
		fmt.Fprintln(os.Stderr, "usage: wailsbindings <go package dir> <wailsjs/go/main dir>")
		os.Exit(exitUsage)
	}
	bound, err := boundMethods(os.Args[1])
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(exitUsage)
	}
	script, err := generatedMethods(filepath.Join(os.Args[2], generatedJS))
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(exitUsage)
	}
	types, err := generatedMethods(filepath.Join(os.Args[2], generatedTypes))
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(exitUsage)
	}
	problems := append(compare(bound, script, generatedJS, true), compare(bound, types, generatedTypes, false)...)
	for _, problem := range problems {
		fmt.Println(problem)
	}
	if len(problems) > 0 {
		fmt.Printf("wails bindings are out of date with the %s methods: run 'wails generate module' in gostman-gui and commit the result.\n", boundStruct)
		os.Exit(1)
	}
	fmt.Printf("wails bindings match the %d exported %s methods.\n", len(bound), boundStruct)
}

func boundMethods(dir string) (map[string]method, error) {
	files, err := filepath.Glob(filepath.Join(dir, "*.go"))
	if err != nil {
		return nil, err
	}
	fileSet := token.NewFileSet()
	methods := map[string]method{}
	for _, file := range files {
		if strings.HasSuffix(file, "_test.go") {
			continue
		}
		parsed, err := parser.ParseFile(fileSet, file, nil, parser.SkipObjectResolution)
		if err != nil {
			return nil, err
		}
		for _, declaration := range parsed.Decls {
			if found, ok := appMethod(declaration); ok {
				methods[found.name] = found
			}
		}
	}
	return methods, nil
}

func appMethod(declaration ast.Decl) (method, bool) {
	function, ok := declaration.(*ast.FuncDecl)
	if !ok || function.Recv == nil || len(function.Recv.List) != 1 || !function.Name.IsExported() {
		return method{}, false
	}
	receiver := function.Recv.List[0].Type
	if star, ok := receiver.(*ast.StarExpr); ok {
		receiver = star.X
	}
	name, ok := receiver.(*ast.Ident)
	if !ok || name.Name != boundStruct {
		return method{}, false
	}
	params := 0
	for _, field := range function.Type.Params.List {
		params += max(1, len(field.Names))
	}
	return method{name: function.Name.Name, params: params}, true
}

func generatedMethods(path string) (map[string]method, error) {
	file, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer file.Close()
	methods := map[string]method{}
	scanner := bufio.NewScanner(file)
	scanner.Buffer(nil, 1<<20)
	for scanner.Scan() {
		declaration, ok := strings.CutPrefix(scanner.Text(), exportPrefix)
		if !ok {
			continue
		}
		name, rest, _ := strings.Cut(declaration, "(")
		list, _, _ := strings.Cut(rest, ")")
		params := 0
		if strings.TrimSpace(list) != "" {
			params = strings.Count(list, ",") + 1
		}
		methods[name] = method{name: name, params: params}
	}
	return methods, scanner.Err()
}

func compare(bound, generated map[string]method, label string, withArity bool) []string {
	var problems []string
	for _, name := range sortedNames(bound) {
		found, ok := generated[name]
		switch {
		case !ok:
			problems = append(problems, fmt.Sprintf("%s: missing %s (a Go method with no binding)", label, name))
		case withArity && found.params != bound[name].params:
			problems = append(problems, fmt.Sprintf("%s: %s takes %d arguments but the Go method takes %d", label, name, found.params, bound[name].params))
		}
	}
	for _, name := range sortedNames(generated) {
		if _, ok := bound[name]; !ok {
			problems = append(problems, fmt.Sprintf("%s: %s has no Go method (a stale binding)", label, name))
		}
	}
	return problems
}

func sortedNames(methods map[string]method) []string {
	names := make([]string, 0, len(methods))
	for name := range methods {
		names = append(names, name)
	}
	slices.Sort(names)
	return names
}
